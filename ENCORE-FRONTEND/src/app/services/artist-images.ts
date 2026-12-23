export type ImageArtist = {
  role?: string | null;
  image?: string | null;
  photos?: string[] | null;
};

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function artistImages(artists: ImageArtist[] | null | undefined): string[] {
  const list = artists ?? [];
  const headliners = list.filter((a) => !a.role || a.role === 'headliner' || a.role === 'headlining');
  const source = headliners.length ? headliners : list;
  const urls = source.flatMap((a) => [a.image, ...(a.photos ?? [])]).filter((u): u is string => !!u);
  return [...new Set(urls)];
}

export function randomCover(snapshot: string | null | undefined, artists: ImageArtist[] | null | undefined): string | null {
  if (snapshot) return snapshot;
  const images = artistImages(artists);
  return images.length ? images[Math.floor(Math.random() * images.length)] : null;
}
