import { useQuery } from "@tanstack/react-query";
import { listTopMovies, listShows } from "@/lib/queries";

export const useTopTen = () => {
  return useQuery({
    queryKey: ["topTen"],
    queryFn: async () => {
      const [movies, shows] = await Promise.all([listTopMovies(), listShows()]);
      return {
        movies: movies.slice(0, 10),
        shows: shows.slice(0, 10),
      };
    },
  });
};
