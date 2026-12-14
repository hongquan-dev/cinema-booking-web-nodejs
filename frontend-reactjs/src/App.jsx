import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { RequireAuth, RequireRole, SessionBootstrap } from './auth/AuthSession';
import { ROLE_ADMIN } from './auth/authLogic';
import AddMovie from './pages/admin/movie/AddMovie';
import MovieList from './pages/admin/movie/MovieList';
import MovieInformation from './pages/admin/movie/MovieInformation';
import SignUp from './pages/auth/SignUp';
import Login from './pages/auth/LogIn';
import CinemaList from './pages/admin/cinema/CinemaList';
import AddCinema from './pages/admin/cinema/AddCinema';
import CinemaInformation from './pages/admin/cinema/CinemaInformation';
import ShowtimeList from './pages/admin/showtime/ShowtimeList';
import ShowtimeInformation from './pages/admin/showtime/ShowtimeInformation';
import AddShowtimePage from './pages/admin/showtime/AddShowtimePage';
import TicketPriceList from './pages/admin/ticket_price/TicketPriceList';
import AddTicketPricePage from './pages/admin/ticket_price/AddTicketPricePage';
import HomePage from './pages/user/HomePage';
import ShowtimePage from './pages/user/ShowtimePage';
import ShowtimeBookingPage from './pages/user/booking/ShowtimeBookingPage';
import MovieBookingPage from './pages/user/booking/MovieBookingPage';
import PaymentPage from './pages/user/payment/PaymentPage';
import TicketPricePage from './pages/user/TicketPricePage';
import FestivalPage from './pages/user/FestivalPage';
import MovieComingSoonPage from './pages/user/booking/MovieComingSoonPage';
import PostList from './pages/admin/post/PostList';
import AddPost from './pages/admin/post/AddPost';
import PostInformation from './pages/admin/post/PostInformation';
import NewsPage from './pages/user/NewsPage';
import PromotionPage from './pages/user/PromotionPage';
import NewsInformation from './pages/user/information_page/NewsInformation';
import PromotionInformation from './pages/user/information_page/PromotionInformation';
import ClientProfilePage from './pages/user/account/ProfilePage';
import IntroductionPage from './pages/user/IntroductionPage';
import AdminProfilePage from './pages/admin/user/ProfilePage';
import ShowtimeDate from './pages/admin/showtime/ShowtimeDate';
import OrderList from './pages/admin/order/OrderList';
import OrderInformation from './pages/admin/order/OrderInformation';
import UserList from './pages/admin/user/UserList';
import AddUser from './pages/admin/user/AddUser';
import UserInformation from './pages/admin/user/UserInformation';
import SupportPage from './pages/admin/support/SupportPage';
import UserTicketsPage from './pages/user/account/UserTicketsPage';
import CheckinPage from './pages/user/checkin/CheckinPage';
import ChatBot from './components/user/common/ChatBot';
import SupportChat from './components/user/common/SupportChat';
import PaymentResult from './pages/user/payment/PaymentResult';
import QrPaymentPage from './pages/user/payment/QrPaymentPage';
import DashboardOverview from './pages/admin/dashboard/DashboardOverview';
import MovieRevenueDetails from './pages/admin/dashboard/MovieRevenueDetails';
import CinemaRevenueDetails from './pages/admin/dashboard/CinemaRevenueDetails';
import FAQPage from './pages/user/footer/FAQPage';
import GroupBookingPage from './pages/user/footer/GroupBookingPage';
import ContactPage from './pages/user/footer/ContactPage';
import PolicyPage from './pages/user/footer/PolicyPage';

function App() {
    return (
        <Router>
            <SessionBootstrap />
            <SupportChat />
            <ChatBot />
            <Routes>
                {/* Auth Routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<SignUp />} />

                {/* ===== Admin Routes ===== */}
                {/* OWASP A01-10: every /admin/* page requires ROLE_ADMIN, taken from GET /api/users/me (server) */}
                <Route element={<RequireRole role={ROLE_ADMIN}><Outlet /></RequireRole>}>

                    {/* Dashboard Routes */}
                    <Route path="/admin/dashboard/overview" element={<DashboardOverview />} />
                    <Route path="/admin/dashboard/movies-revenue" element={<MovieRevenueDetails />} />
                    <Route path="/admin/dashboard/cinemas-revenue" element={<CinemaRevenueDetails />} />

                    {/* Movie Routes */}
                    <Route path="/admin/movies/list" element={<MovieList />} />
                    <Route path="/admin/movies/add" element={<AddMovie />} />
                    <Route path="/admin/movies/info/:id" element={<MovieInformation />} />

                    {/* Cinema Routes */}
                    <Route path="/admin/cinemas/list" element={<CinemaList />} />
                    <Route path="/admin/cinemas/add" element={<AddCinema />} />
                    <Route path="/admin/cinemas/info/:id" element={<CinemaInformation />} />

                    {/* Showtime Routes */}
                    <Route path="/admin/showtimes/list" element={<ShowtimeList />} />
                    <Route path="/admin/showtimes/info/:id" element={<ShowtimeInformation />} />
                    <Route path="/admin/showtimes/add" element={<AddShowtimePage />} />
                    <Route path="/admin/showtimes/date" element={<ShowtimeDate />} />

                    {/* Ticket Price Routes */}
                    <Route path="/admin/ticket-prices/list" element={<TicketPriceList />} />
                    <Route path="/admin/ticket-prices/add" element={<AddTicketPricePage />} />

                    {/* Post Routes */}
                    <Route path="/admin/posts/list" element={<PostList />} />
                    <Route path="/admin/posts/add" element={<AddPost />} />
                    <Route path="/admin/posts/info/:id" element={<PostInformation />} />

                    {/* Order Routes */}
                    <Route path="/admin/orders/list" element={<OrderList />} />
                    <Route path="/admin/orders/info/:id" element={<OrderInformation />} />

                    {/* Customer care chat */}
                    <Route path="/admin/support/:id?" element={<SupportPage />} />

                    {/* User Routes */}
                    <Route path="/admin/profile" element={<AdminProfilePage />} />
                    <Route path="/admin/users/list" element={<UserList />} />
                    <Route path="/admin/users/add" element={<AddUser />} />
                    <Route path="/admin/users/info/:id" element={<UserInformation />} />
                    <Route path="/admin/*" element={<Navigate to="/admin/dashboard/overview" replace />} />
                </Route>

                {/* ===== Client Routes ===== */}

                <Route path="/homepage" element={<HomePage />} />
                <Route path="/showtimes" element={<ShowtimePage />} />
                <Route path="/ticket-prices" element={<TicketPricePage />} />
                <Route path="/festivals" element={<FestivalPage />} />
                <Route path="/news" element={<NewsPage />} />
                <Route path="/promotions" element={<PromotionPage />} />
                <Route path="/about" element={<IntroductionPage />} />

                {/* Footer Client Routes */}
                <Route path="/faqs" element={<FAQPage />} />
                <Route path="/group-booking" element={<GroupBookingPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/policy" element={<PolicyPage />} />

                {/* Information Client Routes */}
                <Route path="/news/:id" element={<NewsInformation />} />
                <Route path="/promotion/:id" element={<PromotionInformation />} />

                {/* Booking Client Routes */}
                <Route path="/booking/:showtimeId" element={<ShowtimeBookingPage />} />
                <Route path="/booking/movie/:movieId" element={<MovieBookingPage />} />
                <Route path="/movie-coming-soon/:movieId" element={<MovieComingSoonPage />} />
                <Route path="/payment" element={<PaymentPage />} />
                <Route path="/payment-result" element={<PaymentResult />} />
                <Route path="/payment/qr/:orderCode" element={<RequireAuth><QrPaymentPage /></RequireAuth>} />

                {/* User Routes */}
                <Route path="/profile" element={<RequireAuth><ClientProfilePage /></RequireAuth>} />
                <Route path="/my-tickets" element={<RequireAuth><UserTicketsPage /></RequireAuth>} />
                {/* Counter check-in: opened from the QR code shown by the staff (/checkin?t=...) */}
                <Route path="/checkin" element={<RequireAuth><CheckinPage /></RequireAuth>} />

                <Route path="/" element={<Navigate to="/homepage" />} />
            </Routes>
        </Router>
    );
}

export default App;