-- 01-cinema-schema.sql - base schema of cinema_booking_db (Docker first start only).
--
-- The schema used to be created by Hibernate (backend-spring-boot, ddl-auto=update), which is no longer used.
-- This is a pg_dump --schema-only of that schema (2026-12-09); 02-cinema-migrations.sh then applies
-- backend-nodejs/migrations/*.sql on top. New schema changes go into a new backend-nodejs/migrations/NNN-*.sql.
--
SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: cinemas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cinemas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    address text NOT NULL,
    created_at timestamp(6) without time zone,
    name character varying(255) NOT NULL,
    phone_number character varying(20),
    updated_at timestamp(6) without time zone
);


--
-- Name: movie_show_dates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.movie_show_dates (
    id uuid NOT NULL,
    show_date date NOT NULL
);


--
-- Name: movies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.movies (
    id uuid NOT NULL,
    age_rating integer,
    created_at timestamp(6) without time zone,
    description text,
    duration integer,
    movie_name character varying(255) NOT NULL,
    poster_url text,
    release_date date,
    selected_actors jsonb,
    selected_countries jsonb,
    selected_directors jsonb,
    selected_formats jsonb,
    selected_genres jsonb,
    selected_languages jsonb,
    updated_at timestamp(6) without time zone
);


--
-- Name: posts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.posts (
    id uuid NOT NULL,
    category character varying(50) NOT NULL,
    content text NOT NULL,
    created_at timestamp(6) without time zone,
    description text,
    status character varying(50) NOT NULL,
    thumbnail_url text,
    title character varying(255) NOT NULL,
    updated_at timestamp(6) without time zone,
    CONSTRAINT posts_category_check CHECK (((category)::text = ANY (ARRAY[('NEWS'::character varying)::text, ('PROMOTION'::character varying)::text, ('FESTIVAL'::character varying)::text, ('ANNOUNCEMENT'::character varying)::text]))),
    CONSTRAINT posts_status_check CHECK (((status)::text = ANY (ARRAY[('DRAFT'::character varying)::text, ('PUBLISHED'::character varying)::text, ('HIDDEN'::character varying)::text])))
);


--
-- Name: rooms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rooms (
    id uuid NOT NULL,
    cols_count integer NOT NULL,
    created_at timestamp(6) without time zone,
    name character varying(255) NOT NULL,
    room_type character varying(50),
    rows_count integer NOT NULL,
    total_seats integer NOT NULL,
    updated_at timestamp(6) without time zone,
    cinema_id uuid NOT NULL
);


--
-- Name: seats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.seats (
    id uuid NOT NULL,
    col_index integer NOT NULL,
    color_code character varying(10),
    created_at timestamp(6) without time zone,
    extra_price numeric(10,2),
    is_active boolean NOT NULL,
    row_index integer NOT NULL,
    seat_number character varying(10) NOT NULL,
    seat_type character varying(50),
    updated_at timestamp(6) without time zone,
    room_id uuid NOT NULL
);


--
-- Name: showtimes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.showtimes (
    id uuid NOT NULL,
    base_price numeric(10,2) NOT NULL,
    created_at timestamp(6) without time zone,
    end_time timestamp(6) without time zone NOT NULL,
    format character varying(50) NOT NULL,
    start_time timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone,
    movie_id uuid NOT NULL,
    room_id uuid NOT NULL
);


--
-- Name: ticket_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ticket_prices (
    id uuid NOT NULL,
    created_at timestamp(6) without time zone,
    customer_type character varying(255),
    day_type character varying(255),
    description character varying(255),
    end_range time(6) without time zone NOT NULL,
    movie_format character varying(255),
    seat_type character varying(255),
    start_range time(6) without time zone NOT NULL,
    ticket_price numeric(10,2) NOT NULL,
    updated_at timestamp(6) without time zone,
    CONSTRAINT ticket_prices_customer_type_check CHECK (((customer_type)::text = ANY ((ARRAY['ADULT'::character varying, 'STUDENT'::character varying, 'CHILD'::character varying, 'ELDER'::character varying])::text[]))),
    CONSTRAINT ticket_prices_day_type_check CHECK (((day_type)::text = ANY ((ARRAY['WEEKDAY'::character varying, 'WEEKEND'::character varying, 'HOLIDAY'::character varying])::text[]))),
    CONSTRAINT ticket_prices_movie_format_check CHECK (((movie_format)::text = ANY ((ARRAY['_2D'::character varying, '_3D'::character varying, 'IMAX'::character varying, 'SCREENX'::character varying, 'LASER_CINEMA'::character varying, 'GOLD_CLASS'::character varying])::text[]))),
    CONSTRAINT ticket_prices_seat_type_check CHECK (((seat_type)::text = ANY ((ARRAY['STANDARD'::character varying, 'VIP'::character varying, 'SWEETBOX'::character varying])::text[])))
);


--
-- Name: tickets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tickets (
    id uuid NOT NULL,
    created_at timestamp(6) without time zone,
    final_price numeric(38,2),
    order_code character varying(255) NOT NULL,
    status character varying(255),
    updated_at timestamp(6) without time zone,
    seat_id uuid,
    showtime_id uuid,
    user_id uuid,
    CONSTRAINT tickets_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'BOOKED'::character varying, 'CANCELLED'::character varying, 'EXPIRED'::character varying])::text[])))
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid NOT NULL,
    address character varying(255),
    avatar text,
    created_at timestamp(6) without time zone,
    email character varying(255) NOT NULL,
    full_name character varying(255),
    is_verified boolean NOT NULL,
    password character varying(255) NOT NULL,
    phone_number character varying(20),
    refresh_token text,
    role character varying(255),
    updated_at timestamp(6) without time zone,
    username character varying(255) NOT NULL,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY ((ARRAY['ROLE_USER'::character varying, 'ROLE_ADMIN'::character varying])::text[])))
);


--
-- Name: verification_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.verification_tokens (
    id uuid NOT NULL,
    expiry_date timestamp(6) without time zone,
    token character varying(255),
    user_id uuid NOT NULL
);


--
-- Name: cinemas cinemas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cinemas
    ADD CONSTRAINT cinemas_pkey PRIMARY KEY (id);


--
-- Name: movie_show_dates movie_show_dates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movie_show_dates
    ADD CONSTRAINT movie_show_dates_pkey PRIMARY KEY (id);


--
-- Name: movies movies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.movies
    ADD CONSTRAINT movies_pkey PRIMARY KEY (id);


--
-- Name: posts posts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.posts
    ADD CONSTRAINT posts_pkey PRIMARY KEY (id);


--
-- Name: rooms rooms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (id);


--
-- Name: seats seats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seats
    ADD CONSTRAINT seats_pkey PRIMARY KEY (id);


--
-- Name: showtimes showtimes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showtimes
    ADD CONSTRAINT showtimes_pkey PRIMARY KEY (id);


--
-- Name: ticket_prices ticket_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ticket_prices
    ADD CONSTRAINT ticket_prices_pkey PRIMARY KEY (id);


--
-- Name: tickets tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_pkey PRIMARY KEY (id);


--
-- Name: users uk6dotkott2kjsp8vw4d0m25fb7; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT uk6dotkott2kjsp8vw4d0m25fb7 UNIQUE (email);


--
-- Name: users ukr43af9ap4edm43mmtq01oddj6; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT ukr43af9ap4edm43mmtq01oddj6 UNIQUE (username);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: verification_tokens verification_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_tokens
    ADD CONSTRAINT verification_tokens_pkey PRIMARY KEY (id);


--
-- Name: tickets fk1f6n3pv4b80wl6gj4ra32ctxk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT fk1f6n3pv4b80wl6gj4ra32ctxk FOREIGN KEY (seat_id) REFERENCES public.seats(id);


--
-- Name: tickets fk4eqsebpimnjen0q46ja6fl2hl; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT fk4eqsebpimnjen0q46ja6fl2hl FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: verification_tokens fk54y8mqsnq1rtyf581sfmrbp4f; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_tokens
    ADD CONSTRAINT fk54y8mqsnq1rtyf581sfmrbp4f FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: showtimes fkeltpyuei1d5g3n6ikpsjwwil6; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showtimes
    ADD CONSTRAINT fkeltpyuei1d5g3n6ikpsjwwil6 FOREIGN KEY (movie_id) REFERENCES public.movies(id);


--
-- Name: seats fkg993pi7ucgy616icmddq8u335; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seats
    ADD CONSTRAINT fkg993pi7ucgy616icmddq8u335 FOREIGN KEY (room_id) REFERENCES public.rooms(id);


--
-- Name: rooms fkjp9bjtvlojbw581bpq23cpw4j; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT fkjp9bjtvlojbw581bpq23cpw4j FOREIGN KEY (cinema_id) REFERENCES public.cinemas(id);


--
-- Name: tickets fko0u22315eoxdv59tn6wsdn8b1; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT fko0u22315eoxdv59tn6wsdn8b1 FOREIGN KEY (showtime_id) REFERENCES public.showtimes(id);


--
-- Name: showtimes fkrumrrbei9jppryk4teoyoetit; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showtimes
    ADD CONSTRAINT fkrumrrbei9jppryk4teoyoetit FOREIGN KEY (room_id) REFERENCES public.rooms(id);


--
-- PostgreSQL database dump complete
--


