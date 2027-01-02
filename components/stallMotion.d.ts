/* the types of stallMotion.js: each takes its section's element and gives back a way to play it again and to stop it */
type Motion = { replay: () => void; stop: () => void };
export function startStall(root: HTMLElement, turns?: boolean): Motion;
export function startMabsut(root: HTMLElement): Motion;
