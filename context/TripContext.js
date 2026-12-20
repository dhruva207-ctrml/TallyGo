"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  createExpense as saveExpense,
  createTrip as saveTrip,
  deleteExpense as removeExpense,
  deleteTrip as removeTrip,
  getTrip as readTrip,
  migrateLegacyTrips,
  setTripActive as updateTripActive,
  subscribeToTrips,
} from "@/lib/trip-storage";
import { useAuth } from "@/context/AuthContext";

const TripContext = createContext(null);

export function TripProvider({ children }) {
  const { user } = useAuth();
  const [trips, setTrips] = useState([]);
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [error, setError] = useState("");

  const refreshTrips = useCallback(() => {
    if (!user?.uid) {
      setTrips([]);
      setLoadingTrips(false);
      setError("");
      return;
    }
    setLoadingTrips(true);
    setError("");
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) {
      refreshTrips();
      return undefined;
    }
    let unsubscribe;
    migrateLegacyTrips(user.uid).catch((migrationError) => setError(migrationError.message));
    unsubscribe = subscribeToTrips(
      user.uid,
      (nextTrips) => {
        setTrips(nextTrips);
        setLoadingTrips(false);
        setError("");
      },
      (loadError) => {
        setError(loadError.message);
        setLoadingTrips(false);
      }
    );
    return () => unsubscribe?.();
  }, [refreshTrips, user?.uid]);

  const createTrip = useCallback(async (input) => {
    return saveTrip(input, user?.uid);
  }, [refreshTrips, user?.uid]);

  const createExpense = useCallback(async (tripId, input) => {
    return saveExpense(tripId, input, user?.uid);
  }, [refreshTrips, user?.uid]);

  const deleteExpense = useCallback(async (expenseId) => {
    return removeExpense(expenseId, user?.uid);
  }, [refreshTrips, user?.uid]);

  const deleteTrip = useCallback(async (tripId) => {
    return removeTrip(tripId, user?.uid);
  }, [refreshTrips, user?.uid]);

  const setTripActive = useCallback(async (tripId, isActive) => {
    return updateTripActive(tripId, isActive, user?.uid);
  }, [refreshTrips, user?.uid]);

  const getTrip = useCallback(async (tripId) => readTrip(tripId, user?.uid), [user?.uid]);

  const value = useMemo(() => ({
    trips,
    activeTrip: trips.find((trip) => trip.isActive) || null,
    loadingTrips,
    error,
    refreshTrips,
    createTrip,
    getTrip,
    createExpense,
    deleteExpense,
    deleteTrip,
    setTripActive,
  }), [trips, loadingTrips, error, refreshTrips, createTrip, getTrip, createExpense, deleteExpense, deleteTrip, setTripActive]);

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrips() {
  const context = useContext(TripContext);
  if (!context) throw new Error("useTrips must be used within a TripProvider");
  return context;
}
