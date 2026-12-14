/**
 * Tiny in-app signal for "today's diary changed". Every home card has its own
 * useNutrition instance, so checking off a meal on one card must tell the
 * calorie and macro cards next to it to refresh.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

export const onNutritionChanged = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const emitNutritionChanged = (): void => {
  listeners.forEach((listener) => listener());
};
