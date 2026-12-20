import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";

const LEGACY_STORAGE_KEY = "trekledger:trips";

function tripsCollection(userId) {
  if (!userId) throw new Error("You must be signed in to access trip data.");
  return collection(getFirebaseDb(), "users", userId, "trips");
}

function tripDocument(tripId, userId) {
  return doc(tripsCollection(userId), tripId);
}

function normalizeTrip(snapshot) {
  const trip = snapshot.data();
  return {
    ...trip,
    _id: snapshot.id,
    expenses: Array.isArray(trip.expenses) ? trip.expenses : [],
  };
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function subscribeToTrips(userId, onData, onError) {
  return onSnapshot(
    tripsCollection(userId),
    (snapshot) => {
      const trips = snapshot.docs
        .map(normalizeTrip)
        .map(({ expenses, ...trip }) => ({
          ...trip,
          expenseCount: expenses.length,
          totalSpent: round2(expenses.reduce((total, expense) => total + expense.totalAmount, 0)),
        }))
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      onData(trips);
    },
    onError
  );
}

export async function migrateLegacyTrips(userId) {
  if (typeof window === "undefined") return;
  const existing = await getDocs(tripsCollection(userId));
  if (!existing.empty) return;

  const saved = window.localStorage.getItem(`trekledger:trips:${encodeURIComponent(userId)}`) ||
    window.localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!saved) return;
  try {
    const trips = JSON.parse(saved);
    if (!Array.isArray(trips)) return;
    await Promise.all(trips.map((trip) => setDoc(
      tripDocument(trip._id || crypto.randomUUID(), userId),
      {
        title: trip.title,
        currency: trip.currency,
        members: trip.members,
        isActive: Boolean(trip.isActive),
        createdAt: trip.createdAt || new Date().toISOString(),
        expenses: Array.isArray(trip.expenses) ? trip.expenses : [],
        updatedAt: serverTimestamp(),
      }
    )));
    window.localStorage.removeItem(`trekledger:trips:${encodeURIComponent(userId)}`);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch (error) {
    throw new Error(`Could not migrate legacy trips: ${error.message}`);
  }
}

export async function getTrip(id, userId) {
  const snapshot = await getDoc(tripDocument(id, userId));
  if (!snapshot.exists()) throw new Error("Trip not found");
  const trip = normalizeTrip(snapshot);
  const { expenses, ...tripDetails } = trip;
  return { trip: tripDetails, expenses };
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
    expenses: [],
  };
  await setDoc(tripDocument(trip._id, userId), {
    title: trip.title,
    currency: trip.currency,
    members: trip.members,
    isActive: trip.isActive,
    createdAt: trip.createdAt,
    expenses: trip.expenses,
    updatedAt: serverTimestamp(),
  });
  return trip;
}

export async function setTripActive(id, isActive, userId) {
  const snapshot = await getDoc(tripDocument(id, userId));
  if (!snapshot.exists()) throw new Error("Trip not found");
  if (isActive) {
    const snapshots = await getDocs(tripsCollection(userId));
    await Promise.all(snapshots.docs.map((tripSnapshot) =>
      updateDoc(tripDocument(tripSnapshot.id, userId), {
        isActive: tripSnapshot.id === id,
        updatedAt: serverTimestamp(),
      })
    ));
  } else {
    await updateDoc(tripDocument(id, userId), {
      isActive: false,
      updatedAt: serverTimestamp(),
    });
  }
  return { ...normalizeTrip(snapshot), isActive };
}

export async function deleteTrip(id, userId) {
  await deleteDoc(tripDocument(id, userId));
}

export async function createExpense(tripId, input, userId) {
  const snapshot = await getDoc(tripDocument(tripId, userId));
  if (!snapshot.exists()) throw new Error("Trip not found");
  const trip = normalizeTrip(snapshot);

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
      .map((split) => ({
        member: String(split.member || "").trim(),
        amountOwed: round2(Number(split.amountOwed || 0)),
        percentage: null,
      }))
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

  const expense = {
    _id: crypto.randomUUID(),
    tripId,
    description,
    totalAmount: round2(totalAmount),
    paidBy,
    splitType,
    splits,
    date: new Date().toISOString(),
  };
  await updateDoc(tripDocument(tripId, userId), {
    expenses: [expense, ...trip.expenses],
    updatedAt: serverTimestamp(),
  });
  return expense;
}

export async function deleteExpense(id, userId) {
  const snapshots = await getDocs(tripsCollection(userId));
  const tripSnapshot = snapshots.docs.find((snapshot) =>
    (snapshot.data().expenses || []).some((expense) => expense._id === id)
  );
  if (!tripSnapshot) throw new Error("Expense not found");
  const trip = tripSnapshot.data();
  await updateDoc(tripDocument(tripSnapshot.id, userId), {
    expenses: (trip.expenses || []).filter((expense) => expense._id !== id),
    updatedAt: serverTimestamp(),
  });
}
