--
-- PostgreSQL database dump
--

\restrict schemadump

-- Dumped from database version 19.0 (Debian 19.0-1.pgdg13+1)
-- Dumped by pg_dump version 19.0 (Debian 19.0-1.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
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
-- Name: game_manifests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.game_manifests (
    game_id text NOT NULL,
    manifest jsonb NOT NULL,
    fetched_at timestamp with time zone NOT NULL
);


--
-- Name: game_manifests game_manifests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.game_manifests
    ADD CONSTRAINT game_manifests_pkey PRIMARY KEY (game_id);


--
-- PostgreSQL database dump complete
--

\unrestrict schemadump

