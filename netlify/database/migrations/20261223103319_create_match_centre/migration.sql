CREATE TABLE "ask_history" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"match_id" text NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "balls" (
	"id" serial PRIMARY KEY,
	"match_id" text NOT NULL,
	"innings_id" integer NOT NULL,
	"seq" integer NOT NULL,
	"over_number" integer NOT NULL,
	"ball_number" integer NOT NULL,
	"batter_id" text NOT NULL,
	"bowler_id" text NOT NULL,
	"batter_runs" integer NOT NULL,
	"extras" integer NOT NULL,
	"total_runs" integer NOT NULL,
	"extra_type" text,
	"is_legal" boolean NOT NULL,
	"is_wicket" boolean NOT NULL,
	"wicket_type" text,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "balls_match_id_seq_unique" UNIQUE("match_id","seq")
);
--> statement-breakpoint
CREATE TABLE "chat_attempts" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"match_id" text NOT NULL,
	"text" text NOT NULL,
	"moderation_status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "commentary" (
	"id" serial PRIMARY KEY,
	"ball_id" integer NOT NULL UNIQUE,
	"commentary_text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "innings" (
	"id" serial PRIMARY KEY,
	"match_id" text NOT NULL,
	"innings_number" integer NOT NULL,
	"batting_team_id" text NOT NULL,
	"bowling_team_id" text NOT NULL,
	"total_runs" integer DEFAULT 0 NOT NULL,
	"wickets" integer DEFAULT 0 NOT NULL,
	"legal_balls" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"striker" integer DEFAULT 0 NOT NULL,
	"partner" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "innings_match_id_innings_number_unique" UNIQUE("match_id","innings_number")
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" text PRIMARY KEY,
	"title" text NOT NULL,
	"team1_id" text NOT NULL,
	"team2_id" text NOT NULL,
	"status" text NOT NULL,
	"venue" text NOT NULL,
	"start_time" timestamp with time zone DEFAULT now() NOT NULL,
	"current_innings" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seq" integer DEFAULT 0 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"next_ball" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"team_id" text NOT NULL,
	"role" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prediction_results" (
	"id" serial PRIMARY KEY,
	"prediction_id" integer NOT NULL UNIQUE,
	"actual_runs" integer NOT NULL,
	"awarded_points" integer NOT NULL,
	"scored_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "predictions" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"match_id" text NOT NULL,
	"innings" integer NOT NULL,
	"over_number" integer NOT NULL,
	"bucket" text NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "predictions_user_id_match_id_innings_over_number_unique" UNIQUE("user_id","match_id","innings","over_number")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "innings_summaries" (
	"innings_id" integer PRIMARY KEY,
	"highlights" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"logo_url" text
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'fan' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "balls_innings_id_over_number_index" ON "balls" ("innings_id","over_number");--> statement-breakpoint
CREATE INDEX "chat_attempts_user_id_created_at_index" ON "chat_attempts" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_messages_match_id_id_index" ON "chat_messages" ("match_id","id");--> statement-breakpoint
CREATE INDEX "predictions_match_id_innings_over_number_index" ON "predictions" ("match_id","innings","over_number");--> statement-breakpoint
ALTER TABLE "ask_history" ADD CONSTRAINT "ask_history_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "ask_history" ADD CONSTRAINT "ask_history_match_id_matches_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id");--> statement-breakpoint
ALTER TABLE "balls" ADD CONSTRAINT "balls_match_id_matches_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id");--> statement-breakpoint
ALTER TABLE "balls" ADD CONSTRAINT "balls_innings_id_innings_id_fkey" FOREIGN KEY ("innings_id") REFERENCES "innings"("id");--> statement-breakpoint
ALTER TABLE "balls" ADD CONSTRAINT "balls_batter_id_players_id_fkey" FOREIGN KEY ("batter_id") REFERENCES "players"("id");--> statement-breakpoint
ALTER TABLE "balls" ADD CONSTRAINT "balls_bowler_id_players_id_fkey" FOREIGN KEY ("bowler_id") REFERENCES "players"("id");--> statement-breakpoint
ALTER TABLE "chat_attempts" ADD CONSTRAINT "chat_attempts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_match_id_matches_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id");--> statement-breakpoint
ALTER TABLE "commentary" ADD CONSTRAINT "commentary_ball_id_balls_id_fkey" FOREIGN KEY ("ball_id") REFERENCES "balls"("id");--> statement-breakpoint
ALTER TABLE "innings" ADD CONSTRAINT "innings_match_id_matches_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id");--> statement-breakpoint
ALTER TABLE "innings" ADD CONSTRAINT "innings_batting_team_id_teams_id_fkey" FOREIGN KEY ("batting_team_id") REFERENCES "teams"("id");--> statement-breakpoint
ALTER TABLE "innings" ADD CONSTRAINT "innings_bowling_team_id_teams_id_fkey" FOREIGN KEY ("bowling_team_id") REFERENCES "teams"("id");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_team1_id_teams_id_fkey" FOREIGN KEY ("team1_id") REFERENCES "teams"("id");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_team2_id_teams_id_fkey" FOREIGN KEY ("team2_id") REFERENCES "teams"("id");--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_team_id_teams_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id");--> statement-breakpoint
ALTER TABLE "prediction_results" ADD CONSTRAINT "prediction_results_prediction_id_predictions_id_fkey" FOREIGN KEY ("prediction_id") REFERENCES "predictions"("id");--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_match_id_matches_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id");--> statement-breakpoint
ALTER TABLE "innings_summaries" ADD CONSTRAINT "innings_summaries_innings_id_innings_id_fkey" FOREIGN KEY ("innings_id") REFERENCES "innings"("id");