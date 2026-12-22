import {
  getCurrentUserId,
  getStartDate,
  getEndDate,
  formatDateForSql,
  formatEndDateForSql,
  playbackReportingSqlRequest,
} from "./utils";
import { getItemDtosByIds } from "./items";
import { SimpleItemDto } from "./types";

export const listMovies = async (): Promise<SimpleItemDto[]> => {
  const userId = await getCurrentUserId();
  const startDate = getStartDate();
  const endDate = getEndDate();

  const queryString = `
SELECT ROWID, *
FROM PlaybackActivity
WHERE UserId = '${userId}'
AND ItemType = 'Movie'
AND DateCreated > '${formatDateForSql(startDate)}'
AND DateCreated <= '${formatEndDateForSql(endDate)}'
ORDER BY rowid DESC
`;
  const data = await playbackReportingSqlRequest(queryString);

  const itemIdIndex = data.colums.findIndex((i: string) => i == "ItemId");
  const movieItemIds = data.results
    .map((result: string[]) => result[itemIdIndex])
    .filter(
      (value: string, index: number, self: string[]) =>
        self.indexOf(value) === index
    );
  return getItemDtosByIds(movieItemIds);
};

// A day with less than this much of a movie doesn't count as a watch.
const MIN_PLAY_SECONDS = 5 * 60;

export type RankedMovie = {
  item: SimpleItemDto;
  timesWatched: number;
  secondsWatched: number;
};

// Ranks movies by how many times they were watched (one per day with at least
// MIN_PLAY_SECONDS of play), then by how much of the movie was watched, then
// by most recent. Runtime plays no part, so long movies don't float to the top.
export const listTopMovies = async (): Promise<RankedMovie[]> => {
  const userId = await getCurrentUserId();
  const startDate = getStartDate();
  const endDate = getEndDate();

  const queryString = `
SELECT ROWID, *
FROM PlaybackActivity
WHERE UserId = '${userId}'
AND ItemType = 'Movie'
AND DateCreated > '${formatDateForSql(startDate)}'
AND DateCreated <= '${formatEndDateForSql(endDate)}'
ORDER BY rowid DESC
`;
  const data = await playbackReportingSqlRequest(queryString);

  const itemIdIndex = data.colums.findIndex((i: string) => i == "ItemId");
  const durationIndex = data.colums.findIndex(
    (i: string) => i == "PlayDuration"
  );
  const dateIndex = data.colums.findIndex((i: string) => i == "DateCreated");

  // Rows are newest first, so the first time we see a movie is its last play.
  const plays = new Map<
    string,
    { recency: number; total: number; perDay: Map<string, number> }
  >();
  data.results.forEach((result: string[], index: number) => {
    const id = result[itemIdIndex];
    const seconds = Math.max(0, parseInt(result[durationIndex]) || 0);
    const day = (result[dateIndex] ?? "").slice(0, 10);
    let entry = plays.get(id);
    if (!entry) {
      entry = { recency: index, total: 0, perDay: new Map() };
      plays.set(id, entry);
    }
    entry.total += seconds;
    entry.perDay.set(day, (entry.perDay.get(day) ?? 0) + seconds);
  });

  const items = await getItemDtosByIds(Array.from(plays.keys()));
  type Scored = RankedMovie & { completion: number; recency: number };
  return items
    .flatMap((item: SimpleItemDto): Scored[] => {
      const entry = plays.get(item.id ?? "");
      if (!entry || entry.total < MIN_PLAY_SECONDS) return [];
      const runtime = item.durationSeconds ?? 0;
      const days = Array.from(entry.perDay.values()).filter(
        (seconds) => seconds >= MIN_PLAY_SECONDS
      ).length;
      return [
        {
          item,
          timesWatched: Math.max(1, days),
          secondsWatched: runtime
            ? Math.min(entry.total, runtime * Math.max(1, days))
            : entry.total,
          completion: runtime ? Math.min(1, entry.total / runtime) : 0,
          recency: entry.recency,
        },
      ];
    })
    .sort(
      (a: Scored, b: Scored) =>
        b.timesWatched - a.timesWatched ||
        b.completion - a.completion ||
        a.recency - b.recency
    )
    .map(({ item, timesWatched, secondsWatched }: Scored) => ({
      item,
      timesWatched,
      secondsWatched,
    }));
};
