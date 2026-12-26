export function rotate<T>(items: T[], offset: number): T[] {
  const index = offset % items.length;
  return [...items.slice(index), ...items.slice(0, index)];
}

export function neighboringChoices<T>(items: T[], index: number): T[] {
  const others = [1, 2].map((step) => items[(index + step) % items.length]);
  return rotate([items[index], ...others], index % 3);
}
