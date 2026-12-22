-- Bloqueo de login persistente (antes vivía en memoria y se perdía al reiniciar la API).
CREATE TABLE "LoginAttempt" (
    "username" TEXT NOT NULL,
    "fails" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3) NOT NULL DEFAULT to_timestamp(0),
    "lastFail" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("username")
);

CREATE INDEX "LoginAttempt_lastFail_idx" ON "LoginAttempt"("lastFail");
