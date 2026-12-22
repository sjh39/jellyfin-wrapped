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

// Less than this much of a movie in total is treated as an accidental play.
const MIN_PLAY_SECONDS = 5 * 60;

export type RankedMovie = {
  item: SimpleItemDto;
  timesWatched: number;
  secondsWatched: number;
};

// Ranks movies by viewings: total time watched divided by runtime, so a movie
// watched twice scores about 2, one finished across two evenings scores 1 and
// one abandoned halfway scores 0.5. Ties go to the most recent. Runtime alone
// never helps, so long movies don't float to the top.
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

  // Rows are newest first, so the first time we see a movie is its last play.
  const plays = new Map<string, { recency: number; total: number }>();
  data.results.forEach((result: string[], index: number) => {
    const id = result[itemIdIndex];
    const seconds = Math.max(0, parseInt(result[durationIndex]) || 0);
    const entry = plays.get(id) ?? { recency: index, total: 0 };
    entry.total += seconds;
    plays.set(id, entry);
  });

  const items = await getItemDtosByIds(Array.from(plays.keys()));
  type Scored = RankedMovie & { viewings: number; recency: number };
  return items
    .flatMap((item: SimpleItemDto): Scored[] => {
      const entry = plays.get(item.id ?? "");
      if (!entry || entry.total < MIN_PLAY_SECONDS) return [];
      const runtime = item.durationSeconds ?? 0;
      // Without a runtime there's nothing to divide by; count it as one viewing.
      const viewings = runtime ? entry.total / runtime : 1;
      return [
        {
          item,
          timesWatched: Math.max(1, Math.round(viewings)),
          secondsWatched: entry.total,
          viewings,
          recency: entry.recency,
        },
      ];
    })
    .sort(
      (a: Scored, b: Scored) => b.viewings - a.viewings || a.recency - b.recency
    )
    .map(({ item, timesWatched, secondsWatched }: Scored) => ({
      item,
      timesWatched,
      secondsWatched,
    }));
};
