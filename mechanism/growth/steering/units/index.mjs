import llm from './llm.mjs';
import tournament from './tournament.mjs';

const units = new Map([
  [llm.name, llm],
  [tournament.name, tournament],
]);

export function getSteeringUnit(name) {
  return units.get(name) || null;
}

export function listSteeringUnits() {
  return [...units.keys()];
}
