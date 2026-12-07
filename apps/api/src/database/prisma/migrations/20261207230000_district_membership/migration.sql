-- Durable district choice and profile fields. Does not grant creator access.
ALTER TABLE "User" ADD COLUMN "bio" TEXT;
ALTER TABLE "User" ADD COLUMN "avatarUrl" TEXT;
ALTER TABLE "User" ADD COLUMN "onboardingState" JSONB;

CREATE TABLE "DistrictMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "district" "DistrictCode" NOT NULL,
    "primary" BOOLEAN NOT NULL DEFAULT false,
    "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DistrictMembership_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DistrictMembership_userId_district_key" ON "DistrictMembership"("userId", "district");
CREATE INDEX "DistrictMembership_userId_primary_idx" ON "DistrictMembership"("userId", "primary");

ALTER TABLE "DistrictMembership" ADD CONSTRAINT "DistrictMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
