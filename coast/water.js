// Polygon test in the same projection as the drawn coastline.
// Used only to avoid showing a forward estimate moving over land.
export function waterAt(tiles, x, y) {
  const tile = tiles.find(({ b: [l, t, r, b] }) => x >= l && x < r && y >= t && y < b);
  return !!tile?.shapes.water?.some((lines) => {
    let inside = false;
    for (const line of lines) {
      for (let i = 0, j = line.length - 2; i < line.length; j = i, i += 2) {
        const ax = line[i],
          ay = line[i + 1],
          bx = line[j],
          by = line[j + 1];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
    }
    return inside;
  });
}
