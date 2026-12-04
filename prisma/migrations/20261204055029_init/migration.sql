-- CreateTable
CREATE TABLE "Student" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "displayName" TEXT,
    "school" TEXT,
    "grade" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "lastSyncedAt" DATETIME,
    "syncStatus" TEXT NOT NULL DEFAULT 'never',
    "syncMessage" TEXT,
    "lastOrigin" TEXT
);

-- CreateTable
CREATE TABLE "GradingPeriod" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" TEXT,
    "endDate" TEXT,
    CONSTRAINT "GradingPeriod_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GradingScale" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tiersJson" TEXT NOT NULL,
    CONSTRAINT "GradingScale_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Course" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "gradingPeriodId" TEXT,
    "scaleId" TEXT,
    "name" TEXT NOT NULL,
    "teacher" TEXT,
    "section" TEXT,
    "period" TEXT,
    "room" TEXT,
    "model" TEXT NOT NULL DEFAULT 'weighted',
    "weightPolicy" TEXT NOT NULL DEFAULT 'normalize',
    "missingPolicy" TEXT NOT NULL DEFAULT 'exclude',
    "dropMode" TEXT NOT NULL DEFAULT 'lowest-percent',
    "letterRounding" INTEGER,
    "reportedPercent" REAL,
    "reportedLetter" TEXT,
    "credits" REAL NOT NULL DEFAULT 5,
    "gpaWeighted" BOOLEAN NOT NULL DEFAULT false,
    "includeInGpa" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "targetPercent" REAL,
    "origin" TEXT NOT NULL,
    "sourceId" TEXT,
    "importedAt" DATETIME,
    CONSTRAINT "Course_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Course_gradingPeriodId_fkey" FOREIGN KEY ("gradingPeriodId") REFERENCES "GradingPeriod" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Course_scaleId_fkey" FOREIGN KEY ("scaleId") REFERENCES "GradingScale" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GradingCategory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "courseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "weight" REAL NOT NULL DEFAULT 0,
    "dropLowest" INTEGER NOT NULL DEFAULT 0,
    "excluded" BOOLEAN NOT NULL DEFAULT false,
    "extraCredit" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "GradingCategory_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Assignment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "courseId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "gradingPeriodId" TEXT,
    "name" TEXT NOT NULL,
    "dueDate" TEXT,
    "assignedDate" TEXT,
    "earned" REAL,
    "possible" REAL NOT NULL,
    "multiplier" REAL NOT NULL DEFAULT 1,
    "excluded" BOOLEAN NOT NULL DEFAULT false,
    "missing" BOOLEAN NOT NULL DEFAULT false,
    "late" BOOLEAN NOT NULL DEFAULT false,
    "incomplete" BOOLEAN NOT NULL DEFAULT false,
    "exempt" BOOLEAN NOT NULL DEFAULT false,
    "dropped" BOOLEAN NOT NULL DEFAULT false,
    "turnedIn" BOOLEAN NOT NULL DEFAULT false,
    "scoreText" TEXT,
    "comments" TEXT,
    "origin" TEXT NOT NULL,
    "sourceId" TEXT,
    "importedAt" DATETIME,
    "dedupeKey" TEXT NOT NULL,
    CONSTRAINT "Assignment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Assignment_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "GradingCategory" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Assignment_gradingPeriodId_fkey" FOREIGN KEY ("gradingPeriodId") REFERENCES "GradingPeriod" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Scenario" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "targetsJson" TEXT NOT NULL DEFAULT '{}',
    "courseSettingsJson" TEXT NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Scenario_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AssignmentOverride" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scenarioId" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "earnedSet" BOOLEAN NOT NULL DEFAULT false,
    "earned" REAL,
    "possible" REAL,
    "excluded" BOOLEAN,
    CONSTRAINT "AssignmentOverride_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssignmentOverride_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ScenarioAssignment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scenarioId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "earned" REAL,
    "possible" REAL NOT NULL,
    "multiplier" REAL NOT NULL DEFAULT 1,
    "dueDate" TEXT,
    "notes" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "ScenarioAssignment_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GradeSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "takenAt" DATETIME NOT NULL,
    "percent" REAL,
    "letter" TEXT,
    "categoriesJson" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    CONSTRAINT "GradeSnapshot_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GradeSnapshot_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SyncSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "message" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    CONSTRAINT "SyncSession_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "json" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AppSettings_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RawImport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "filename" TEXT,
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RawImport_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "GradingPeriod_studentId_idx" ON "GradingPeriod"("studentId");

-- CreateIndex
CREATE INDEX "GradingScale_studentId_idx" ON "GradingScale"("studentId");

-- CreateIndex
CREATE INDEX "Course_studentId_sortOrder_idx" ON "Course"("studentId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Course_studentId_sourceId_key" ON "Course"("studentId", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "GradingCategory_courseId_name_key" ON "GradingCategory"("courseId", "name");

-- CreateIndex
CREATE INDEX "Assignment_categoryId_idx" ON "Assignment"("categoryId");

-- CreateIndex
CREATE INDEX "Assignment_courseId_dueDate_idx" ON "Assignment"("courseId", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "Assignment_courseId_dedupeKey_key" ON "Assignment"("courseId", "dedupeKey");

-- CreateIndex
CREATE INDEX "Scenario_studentId_idx" ON "Scenario"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentOverride_scenarioId_assignmentId_key" ON "AssignmentOverride"("scenarioId", "assignmentId");

-- CreateIndex
CREATE INDEX "ScenarioAssignment_scenarioId_idx" ON "ScenarioAssignment"("scenarioId");

-- CreateIndex
CREATE INDEX "GradeSnapshot_courseId_takenAt_idx" ON "GradeSnapshot"("courseId", "takenAt");

-- CreateIndex
CREATE INDEX "SyncSession_studentId_startedAt_idx" ON "SyncSession"("studentId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AppSettings_studentId_key" ON "AppSettings"("studentId");

-- CreateIndex
CREATE INDEX "RawImport_studentId_idx" ON "RawImport"("studentId");
