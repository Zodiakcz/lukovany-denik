-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Poll" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "dates" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "chosenDate" TEXT,
    "inviteEventId" TEXT,
    "inviteOnline" BOOLEAN NOT NULL DEFAULT false,
    "inviteLocation" TEXT,
    "inviteMinutes" INTEGER,
    "inviteJoinUrl" TEXT,
    "inviteSentBy" TEXT,
    "inviteSentAt" DATETIME
);
INSERT INTO "new_Poll" ("chosenDate", "createdAt", "createdBy", "dates", "id", "slug", "title") SELECT "chosenDate", "createdAt", "createdBy", "dates", "id", "slug", "title" FROM "Poll";
DROP TABLE "Poll";
ALTER TABLE "new_Poll" RENAME TO "Poll";
CREATE UNIQUE INDEX "Poll_slug_key" ON "Poll"("slug");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
