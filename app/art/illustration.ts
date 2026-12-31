import bakery from "./bakery.svg";
import cases from "./cases.svg";
import fridge from "./fridge.svg";
import mystery from "./mystery.svg";
import pool from "./pool.svg";
import train from "./train.svg";
import umbrellas from "./umbrellas.svg";

// Artwork can change without changing a sealed puzzle or its ID.
const scenes = new Map([
  ["office-fridge", { src: fridge, alt: "A yellow fridge in the office kitchen." }],
  ["practice-umbrellas-v2", { src: umbrellas, alt: "A yellow umbrella outside a café in the rain." }],
  ["bakery-line", { src: bakery, alt: "Loaves and rolls in a bakery window." }],
  ["mystery-series", { src: mystery, alt: "A magnifying glass over a moonlit city." }],
  ["hotel-pool", { src: pool, alt: "A striped ball floating in the hotel pool." }],
  ["night-train", { src: train, alt: "A train with glowing windows under a crescent moon." }],
]);

export function illustration(puzzleId: string) {
  return scenes.get(puzzleId) ?? { src: cases, alt: "A pencil and a sealed envelope." };
}
