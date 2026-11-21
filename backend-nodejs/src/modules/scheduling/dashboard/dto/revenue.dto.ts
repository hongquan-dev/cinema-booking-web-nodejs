/** Port of dto/revenue/MovieRevenueResponse.java */
export interface MovieRevenueResponse {
  movieName: string | null;
  totalTickets: number | null;
  totalRevenue: number | null;
}

/** Port of dto/revenue/CinemaRevenueResponse.java */
export interface CinemaRevenueResponse {
  cinemaName: string | null;
  totalTickets: number | null;
  totalRevenue: number | null;
}

/** Port of dto/revenue/CinemaMonthlyRevenueResponse.java */
export interface CinemaMonthlyRevenueResponse {
  cinemaName: string | null;
  monthYear: string;
  totalTickets: number;
  totalRevenue: number;
}
