import { get, onValue, ref, remove, runTransaction, set } from "firebase/database";
import { getFirebaseDatabase } from "@/lib/firebase";

const LEGACY_STORAGE_KEY = "trekledger:trips";
const USER_STORAGE_PREFIX = "trekledger:trips:";

function tripsRef(userId) {
  if (!userId) throw new Error("You must be signed in to access trip data.");
  return ref(getFirebaseDatabase(), `users/${userId}/trips`);
}

function tripRef(tripId, userId) {
  if (!userId) throw new Error("You must be signed in to access trip data.");
  if (!tripId || [".", "#", "$", "[", "]", "/"].some((character) => tripId.includes(character))) {
    throw new Error("Trip not found");
  }
  return ref(getFirebaseDatabase(), `users/${userId}/trips/${tripId}`);
}

function normalizeTrip(tripId, value) {
  if (!value) return null;
  const expensesValue = value.expenses || {};
  const expenses = Array.isArray(expensesValue)
    ? expensesValue.filter(Boolean)
    : Object.values(expensesValue);
  return { ...value, _id: value._id || tripId, expenses };
}

function listTrips(value) {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value)
    .map(([id, trip]) => normalizeTrip(id, trip))
    .filter(Boolean);
}

function toSummary(trip) {
  const { expenses, ...details } = trip;
  return {
    ...details,
    expenseCount: expenses.length,
    totalSpent: round2(expenses.reduce((total, expense) => total + Number(expense.totalAmount || 0), 0)),
  };
}

function toDetails(trip) {
  const { expenses, ...details } = trip;
  return { trip: details, expenses };
}

function readLegacyTrips(userId) {
  if (typeof window === "undefined") return [];
  const userKey = `${USER_STORAGE_PREFIX}${encodeURIComponent(userId)}`;
  const saved = window.localStorage.getItem(userKey) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!saved) return [];
  try {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Saved trip data is invalid.");
    return parsed.map((trip) => ({
      ...trip,
      _id: trip._id || crypto.randomUUID(),
      expenses: Array.isArray(trip.expenses)
        ? Object.fromEntries(trip.expenses.filter(Boolean).map((expense) => [expense._id || crypto.randomUUID(), expense]))
        : trip.expenses || {},
    }));
  } catch (error) {
    throw new Error(`Could not read saved trips: ${error.message}`);
  }
}

async function migrateLegacyTrips(userId) {
  if (typeof window === "undefined") return;
  const localTrips = readLegacyTrips(userId);
  if (!localTrips.length) return;
  const transaction = await runTransaction(tripsRef(userId), (existing) => {
    if (existing && Object.keys(existing).length) return;
    return Object.fromEntries(localTrips.map((trip) => [trip._id, trip]));
  });
  if (transaction.committed) {
    window.localStorage.removeItem(`${USER_STORAGE_PREFIX}${encodeURIComponent(userId)}`);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  }
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export async function getTrips(userId) {
  await migrateLegacyTrips(userId);
  const snapshot = await get(tripsRef(userId));
  return listTrips(snapshot.val())
    .map(toSummary)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function getTrip(id, userId) {
  await migrateLegacyTrips(userId);
  const snapshot = await get(tripRef(id, userId));
  const trip = normalizeTrip(id, snapshot.val());
  if (!trip) throw new Error("Trip not found");
  return toDetails(trip);
}

export function subscribeTrips(userId, onUpdate, onError) {
  const unsubscribe = onValue(tripsRef(userId), (snapshot) => {
    const trips = listTrips(snapshot.val())
      .map(toSummary)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    onUpdate(trips);
  }, onError);
  migrateLegacyTrips(userId).catch(onError);
  return unsubscribe;
}

export function subscribeTrip(id, userId, onUpdate, onError) {
  return onValue(tripRef(id, userId), (snapshot) => {
    const trip = normalizeTrip(id, snapshot.val());
    if (!trip) {
      onError?.(new Error("Trip not found"));
      return;
    }
    onUpdate(toDetails(trip));
  }, onError);
}

export async function createTrip({ title, currency, members }, userId) {
  const cleanTitle = String(title || "").trim();
  const cleanMembers = Array.isArray(members)
    ? [...new Set(members.map((member) => String(member).trim()).filter(Boolean))]
    : [];
  if (!cleanTitle) throw new Error("Trip title is required");
  if (!cleanMembers.length) throw new Error("Add at least one member");

  const trip = {
    _id: crypto.randomUUID(),
    title: cleanTitle,
    currency: String(currency || "INR").trim() || "INR",
    members: cleanMembers,
    isActive: false,
    createdAt: new Date().toISOString(),
    expenses: {},
  };
  await set(tripRef(trip._id, userId), trip);
  return trip;
}

export async function setTripActive(id, isActive, userId) {
  const transaction = await runTransaction(tripsRef(userId), (current) => {
    if (!current?.[id]) return;
    return Object.fromEntries(Object.entries(current).map(([tripId, trip]) => [
      tripId,
      { ...trip, isActive: tripId === id && Boolean(isActive) },
    ]));
  });
  if (!transaction.committed) throw new Error("Trip not found");
  const trip = normalizeTrip(id, transaction.snapshot.val()[id]);
  return toDetails(trip).trip;
}

export async function deleteTrip(id, userId) {
  const target = tripRef(id, userId);
  const snapshot = await get(target);
  if (!snapshot.exists()) throw new Error("Trip not found");
  await remove(target);
}

function buildExpense(input, trip, tripId) {
  const description = String(input.description || "").trim();
  const totalAmount = Number(input.totalAmount);
  const paidBy = String(input.paidBy || "").trim();
  const splitType = input.splitType || "EQUAL";
  if (!description) throw new Error("Description is required");
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) throw new Error("Total amount must be greater than zero");
  if (!trip.members.includes(paidBy)) throw new Error("Payer must be a trip member");
  if (!["EQUAL", "EXACT", "PERCENTAGE"].includes(splitType)) throw new Error("Invalid split type");

  let splits = [];
  if (splitType === "EQUAL") {
    const selected = Array.isArray(input.selectedMembers)
      ? [...new Set(input.selectedMembers.filter((member) => trip.members.includes(member)))]
      : [];
    if (!selected.length) throw new Error("Select at least one member");
    const perMember = round2(totalAmount / selected.length);
    const difference = round2(totalAmount - round2(perMember * selected.length));
    splits = selected.map((member, index) => ({
      member,
      amountOwed: round2(index === 0 ? perMember + difference : perMember),
      percentage: round2(100 / selected.length),
    }));
  } else if (splitType === "EXACT") {
    splits = (Array.isArray(input.splits) ? input.splits : [])
      .map((split) => ({ member: String(split.member || "").trim(), amountOwed: round2(Number(split.amountOwed || 0)), percentage: null }))
      .filter((split) => split.member && split.amountOwed > 0);
    const sum = round2(splits.reduce((total, split) => total + split.amountOwed, 0));
    if (splits.some((split) => !trip.members.includes(split.member)) || Math.abs(sum - totalAmount) > 0.009) {
      throw new Error("Exact split amounts must equal the total amount and use trip members");
    }
  } else {
    splits = (Array.isArray(input.splits) ? input.splits : [])
      .map((split) => ({
        member: String(split.member || "").trim(),
        percentage: round2(Number(split.percentage || 0)),
        amountOwed: round2((totalAmount * Number(split.percentage || 0)) / 100),
      }))
      .filter((split) => split.member && split.percentage > 0);
    const sum = round2(splits.reduce((total, split) => total + split.percentage, 0));
    if (splits.some((split) => !trip.members.includes(split.member)) || Math.abs(sum - 100) > 0.01) {
      throw new Error("Percentages must total 100% and use trip members");
    }
  }

  return {
    _id: crypto.randomUUID(),
    tripId,
    description,
    totalAmount: round2(totalAmount),
    paidBy,
    splitType,
    splits,
    date: new Date().toISOString(),
  };
}

export async function createExpense(tripId, input, userId) {
  const { trip } = await getTrip(tripId, userId);
  const expense = buildExpense(input, trip, tripId);
  await set(ref(getFirebaseDatabase(), `users/${userId}/trips/${tripId}/expenses/${expense._id}`), expense);
  return expense;
}

export async function deleteExpense(id, userId) {
  const trips = await getTrips(userId);
  for (const trip of trips) {
    const { expenses } = await getTrip(trip._id, userId);
    if (expenses.some((expense) => expense._id === id)) {
      await remove(ref(getFirebaseDatabase(), `users/${userId}/trips/${trip._id}/expenses/${id}`));
      return;
    }
  }
  throw new Error("Expense not found");
}
