import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Closed-loop referral and emergency transport coordination.
 *
 * The application's development connection still uses synchronize:true, but the
 * production data-source runs with synchronize:false, so every schema change
 * must also exist here. ALTER TYPE ... ADD VALUE is used, therefore the
 * migration is marked non-transactional (PostgreSQL cannot use a new enum value
 * in the same transaction that added it).
 */
export class AddReferralCoordination1796000000000 implements MigrationInterface {
  name = 'AddReferralCoordination1796000000000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ---------- Existing enums ----------
    for (const value of ['FACILITY_COORDINATOR', 'TRANSPORT_COORDINATOR']) {
      await queryRunner.query(
        `ALTER TYPE "public"."users_role_enum" ADD VALUE IF NOT EXISTS '${value}'`,
      );
    }
    for (const value of [
      'REFERRAL_CREATED',
      'REFERRAL_RECEIVED',
      'REFERRAL_ACCEPTED',
      'REFERRAL_REJECTED',
      'REFERRAL_ARRIVAL',
      'REFERRAL_OUTCOME',
      'REFERRAL_CANCELLED',
      'TRANSPORT_REQUESTED',
      'TRANSPORT_ASSIGNED',
      'TRANSPORT_STATUS',
    ]) {
      await queryRunner.query(
        `ALTER TYPE "public"."notifications_type_enum" ADD VALUE IF NOT EXISTS '${value}'`,
      );
    }
    for (const value of [
      'CREATED',
      'SENT',
      'UNDER_REVIEW',
      'ACCEPTED',
      'REJECTED',
      'AWAITING_TRANSPORT',
      'AWAITING_ARRIVAL',
      'TRANSPORT_ASSIGNED',
      'PICKED_UP',
      'IN_TRANSIT',
      'ARRIVED',
      'UNDER_CARE',
      'EXPIRED',
      'TRANSPORT_CANCELLED',
      'NO_SHOW',
    ]) {
      await queryRunner.query(
        `ALTER TYPE "public"."referrals_status_enum" ADD VALUE IF NOT EXISTS '${value}'`,
      );
    }

    // ---------- New enums ----------
    await queryRunner.query(
      `CREATE TYPE "public"."facilities_type_enum" AS ENUM('DISTRICT_HOSPITAL', 'HEALTH_CENTRE', 'MEDICAL_COLLEGE', 'PRIVATE_HOSPITAL', 'DIAGNOSTIC_CENTRE', 'SPECIALIST_CLINIC', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."facilities_emergencyavailability_enum" AS ENUM('VERIFIED', 'REPORTED', 'UNKNOWN')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."facility_services_availability_enum" AS ENUM('VERIFIED', 'REPORTED', 'UNKNOWN')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."referral_status_history_fromstatus_enum" AS ENUM('PENDING', 'ACKNOWLEDGED', 'CREATED', 'SENT', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'AWAITING_TRANSPORT', 'AWAITING_ARRIVAL', 'TRANSPORT_ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVED', 'UNDER_CARE', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'TRANSPORT_CANCELLED', 'NO_SHOW')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."referral_status_history_tostatus_enum" AS ENUM('PENDING', 'ACKNOWLEDGED', 'CREATED', 'SENT', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'AWAITING_TRANSPORT', 'AWAITING_ARRIVAL', 'TRANSPORT_ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVED', 'UNDER_CARE', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'TRANSPORT_CANCELLED', 'NO_SHOW')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."referral_outcomes_category_enum" AS ENUM('TREATMENT_PROVIDED', 'ADMITTED', 'FURTHER_REFERRAL_REQUIRED', 'DISCHARGED', 'TRANSFERRED', 'UNABLE_TO_COMPLETE', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."referral_attachments_kind_enum" AS ENUM('REFERRAL', 'OUTCOME')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transport_requests_priority_enum" AS ENUM('ROUTINE', 'URGENT', 'EMERGENCY')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transport_requests_transporttype_enum" AS ENUM('AMBULANCE_BASIC', 'AMBULANCE_ADVANCED', 'NON_EMERGENCY_VAN', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transport_requests_status_enum" AS ENUM('REQUESTED', 'ASSIGNED', 'ACCEPTED', 'REJECTED', 'PICKUP_CONFIRMED', 'IN_TRANSIT', 'ARRIVED', 'COMPLETED', 'CANCELLED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transport_status_history_fromstatus_enum" AS ENUM('REQUESTED', 'ASSIGNED', 'ACCEPTED', 'REJECTED', 'PICKUP_CONFIRMED', 'IN_TRANSIT', 'ARRIVED', 'COMPLETED', 'CANCELLED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."transport_status_history_tostatus_enum" AS ENUM('REQUESTED', 'ASSIGNED', 'ACCEPTED', 'REJECTED', 'PICKUP_CONFIRMED', 'IN_TRANSIT', 'ARRIVED', 'COMPLETED', 'CANCELLED')`,
    );

    // ---------- Facilities ----------
    await queryRunner.query(`
      CREATE TABLE "facilities" (
        "id" SERIAL NOT NULL,
        "name" character varying NOT NULL,
        "type" "public"."facilities_type_enum" NOT NULL DEFAULT 'DISTRICT_HOSPITAL',
        "address" text NOT NULL,
        "district" character varying NOT NULL,
        "upazila" character varying,
        "latitude" numeric(9,6),
        "longitude" numeric(9,6),
        "phone" character varying,
        "email" character varying,
        "contactPerson" character varying,
        "operatingHours" text,
        "emergencyAvailable" boolean NOT NULL DEFAULT false,
        "emergencyAvailability" "public"."facilities_emergencyavailability_enum" NOT NULL DEFAULT 'UNKNOWN',
        "acceptingReferrals" boolean NOT NULL DEFAULT true,
        "referralInstructions" text,
        "isVerified" boolean NOT NULL DEFAULT false,
        "lastVerifiedAt" TIMESTAMP,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_facilities" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_facilities_name" ON "facilities" ("name")`);
    await queryRunner.query(`CREATE INDEX "IDX_facilities_district" ON "facilities" ("district")`);
    await queryRunner.query(`CREATE INDEX "IDX_facilities_type" ON "facilities" ("type")`);
    await queryRunner.query(
      `CREATE INDEX "IDX_facilities_active_accepting" ON "facilities" ("isActive", "acceptingReferrals")`,
    );

    await queryRunner.query(`
      CREATE TABLE "facility_services" (
        "id" SERIAL NOT NULL,
        "facilityId" integer NOT NULL,
        "name" character varying NOT NULL,
        "specialty" character varying,
        "isEmergency" boolean NOT NULL DEFAULT false,
        "availability" "public"."facility_services_availability_enum" NOT NULL DEFAULT 'UNKNOWN',
        "notes" text,
        "lastUpdatedAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_facility_services" PRIMARY KEY ("id"),
        CONSTRAINT "FK_facility_services_facility" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_facility_services_facility_name" ON "facility_services" ("facilityId", "name")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_facility_services_specialty" ON "facility_services" ("specialty")`,
    );

    // ---------- Users ----------
    await queryRunner.query(`ALTER TABLE "users" ADD "facilityId" integer`);
    await queryRunner.query(`ALTER TABLE "users" ADD "transportProvider" character varying`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_users_facility" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_users_facility" ON "users" ("facilityId")`);

    // ---------- Referrals ----------
    await queryRunner.query(`ALTER TABLE "referrals" ADD "referralCode" character varying`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "sourceFacilityName" character varying`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "destinationFacilityId" integer`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "specialty" character varying`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "requestedServices" text`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "transportRequired" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "acceptedAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "acceptedById" integer`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "rejectionReason" text`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "assignedDepartment" character varying`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "assignedClinicianId" integer`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "arrivalInstructions" text`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "expectedArrivalAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "arrivedAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "arrivalConfirmedById" integer`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "handoverNotes" text`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "underCareAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "closedAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "cancelledAt" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "cancelReason" text`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "statusVersion" integer NOT NULL DEFAULT 1`);
    await queryRunner.query(`ALTER TABLE "referrals" ADD "statusChangedAt" TIMESTAMP`);
    await queryRunner.query(
      `ALTER TABLE "referrals" ADD CONSTRAINT "FK_referrals_destination_facility" FOREIGN KEY ("destinationFacilityId") REFERENCES "facilities"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "referrals" ADD CONSTRAINT "FK_referrals_accepted_by" FOREIGN KEY ("acceptedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "referrals" ADD CONSTRAINT "FK_referrals_assigned_clinician" FOREIGN KEY ("assignedClinicianId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "referrals" ADD CONSTRAINT "FK_referrals_arrival_confirmed_by" FOREIGN KEY ("arrivalConfirmedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_referrals_referral_code" ON "referrals" ("referralCode")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_referrals_status_created" ON "referrals" ("status", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_referrals_destination_status" ON "referrals" ("destinationFacilityId", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_referrals_patient_created" ON "referrals" ("patientId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_referrals_referrer_created" ON "referrals" ("referredById", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_referrals_urgency_status" ON "referrals" ("urgency", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_referrals_status_updated" ON "referrals" ("status", "updatedAt")`,
    );
    // Legacy rows are backfilled with the moment they were created so the
    // timeline reads sensibly before the first interaction under the new flow.
    await queryRunner.query(
      `UPDATE "referrals" SET "statusChangedAt" = "createdAt" WHERE "statusChangedAt" IS NULL`,
    );

    // ---------- Referral timeline / outcomes / attachments ----------
    await queryRunner.query(`
      CREATE TABLE "referral_status_history" (
        "id" SERIAL NOT NULL,
        "referralId" integer NOT NULL,
        "fromStatus" "public"."referral_status_history_fromstatus_enum",
        "toStatus" "public"."referral_status_history_tostatus_enum" NOT NULL,
        "actorId" integer,
        "note" text,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_referral_status_history" PRIMARY KEY ("id"),
        CONSTRAINT "FK_referral_status_history_referral" FOREIGN KEY ("referralId") REFERENCES "referrals"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_referral_status_history_actor" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_referral_status_history_referral_created" ON "referral_status_history" ("referralId", "createdAt")`,
    );

    await queryRunner.query(`
      CREATE TABLE "referral_outcomes" (
        "id" SERIAL NOT NULL,
        "referralId" integer NOT NULL,
        "category" "public"."referral_outcomes_category_enum" NOT NULL,
        "receivingClinicianId" integer,
        "department" character varying,
        "clinicalSummary" text,
        "followUpRecommendation" text,
        "furtherReferralRequired" boolean NOT NULL DEFAULT false,
        "submittedById" integer,
        "completedAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_referral_outcomes" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_referral_outcomes_referral" UNIQUE ("referralId"),
        CONSTRAINT "FK_referral_outcomes_referral" FOREIGN KEY ("referralId") REFERENCES "referrals"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_referral_outcomes_clinician" FOREIGN KEY ("receivingClinicianId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
        CONSTRAINT "FK_referral_outcomes_submitted_by" FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "referral_attachments" (
        "id" SERIAL NOT NULL,
        "referralId" integer NOT NULL,
        "uploadedById" integer,
        "kind" "public"."referral_attachments_kind_enum" NOT NULL DEFAULT 'REFERRAL',
        "originalName" character varying NOT NULL,
        "storedName" character varying NOT NULL,
        "mimeType" character varying NOT NULL,
        "sizeBytes" integer NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_referral_attachments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_referral_attachments_referral" FOREIGN KEY ("referralId") REFERENCES "referrals"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_referral_attachments_uploaded_by" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_referral_attachments_referral_created" ON "referral_attachments" ("referralId", "createdAt")`,
    );

    // ---------- Transport ----------
    await queryRunner.query(`
      CREATE TABLE "transport_requests" (
        "id" SERIAL NOT NULL,
        "transportCode" character varying,
        "referralId" integer NOT NULL,
        "requestedById" integer NOT NULL,
        "assignedCoordinatorId" integer,
        "pickupLocation" text NOT NULL,
        "pickupArea" character varying,
        "destinationFacilityName" character varying NOT NULL,
        "priority" "public"."transport_requests_priority_enum" NOT NULL DEFAULT 'URGENT',
        "transportType" "public"."transport_requests_transporttype_enum" NOT NULL DEFAULT 'AMBULANCE_BASIC',
        "specialInstructions" text,
        "status" "public"."transport_requests_status_enum" NOT NULL DEFAULT 'REQUESTED',
        "assignedAt" TIMESTAMP,
        "acceptedAt" TIMESTAMP,
        "rejectedAt" TIMESTAMP,
        "rejectionReason" text,
        "pickupConfirmedAt" TIMESTAMP,
        "inTransitAt" TIMESTAMP,
        "arrivedAt" TIMESTAMP,
        "completedAt" TIMESTAMP,
        "cancelledAt" TIMESTAMP,
        "cancellationReason" text,
        "statusVersion" integer NOT NULL DEFAULT 1,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_transport_requests" PRIMARY KEY ("id"),
        CONSTRAINT "FK_transport_requests_referral" FOREIGN KEY ("referralId") REFERENCES "referrals"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_transport_requests_requested_by" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_transport_requests_coordinator" FOREIGN KEY ("assignedCoordinatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_transport_requests_code" ON "transport_requests" ("transportCode")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_transport_requests_status_created" ON "transport_requests" ("status", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_transport_requests_coordinator_status" ON "transport_requests" ("assignedCoordinatorId", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_transport_requests_referral_status" ON "transport_requests" ("referralId", "status")`,
    );

    await queryRunner.query(`
      CREATE TABLE "transport_status_history" (
        "id" SERIAL NOT NULL,
        "transportId" integer NOT NULL,
        "fromStatus" "public"."transport_status_history_fromstatus_enum",
        "toStatus" "public"."transport_status_history_tostatus_enum" NOT NULL,
        "actorId" integer,
        "note" text,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_transport_status_history" PRIMARY KEY ("id"),
        CONSTRAINT "FK_transport_status_history_transport" FOREIGN KEY ("transportId") REFERENCES "transport_requests"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_transport_status_history_actor" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_transport_status_history_transport_created" ON "transport_status_history" ("transportId", "createdAt")`,
    );

    // ---------- Notifications ----------
    await queryRunner.query(`ALTER TABLE "notifications" ADD "link" character varying`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "link"`);

    await queryRunner.query(`DROP INDEX "public"."IDX_transport_status_history_transport_created"`);
    await queryRunner.query(`DROP TABLE "transport_status_history"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_transport_requests_referral_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_transport_requests_coordinator_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_transport_requests_status_created"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_transport_requests_code"`);
    await queryRunner.query(`DROP TABLE "transport_requests"`);

    await queryRunner.query(`DROP INDEX "public"."IDX_referral_attachments_referral_created"`);
    await queryRunner.query(`DROP TABLE "referral_attachments"`);
    await queryRunner.query(`DROP TABLE "referral_outcomes"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_referral_status_history_referral_created"`);
    await queryRunner.query(`DROP TABLE "referral_status_history"`);

    await queryRunner.query(`DROP INDEX "public"."IDX_referrals_status_updated"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_referrals_urgency_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_referrals_referrer_created"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_referrals_patient_created"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_referrals_destination_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_referrals_status_created"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_referrals_referral_code"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP CONSTRAINT "FK_referrals_arrival_confirmed_by"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP CONSTRAINT "FK_referrals_assigned_clinician"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP CONSTRAINT "FK_referrals_accepted_by"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP CONSTRAINT "FK_referrals_destination_facility"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "statusChangedAt"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "statusVersion"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "cancelReason"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "cancelledAt"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "closedAt"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "underCareAt"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "handoverNotes"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "arrivalConfirmedById"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "arrivedAt"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "expectedArrivalAt"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "arrivalInstructions"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "assignedClinicianId"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "assignedDepartment"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "rejectionReason"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "acceptedById"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "acceptedAt"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "transportRequired"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "requestedServices"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "specialty"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "destinationFacilityId"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "sourceFacilityName"`);
    await queryRunner.query(`ALTER TABLE "referrals" DROP COLUMN "referralCode"`);

    await queryRunner.query(`DROP INDEX "public"."IDX_users_facility"`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "FK_users_facility"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "transportProvider"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "facilityId"`);

    await queryRunner.query(`DROP INDEX "public"."IDX_facility_services_specialty"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_facility_services_facility_name"`);
    await queryRunner.query(`DROP TABLE "facility_services"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_facilities_active_accepting"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_facilities_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_facilities_district"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_facilities_name"`);
    await queryRunner.query(`DROP TABLE "facilities"`);

    await queryRunner.query(`DROP TYPE "public"."transport_status_history_tostatus_enum"`);
    await queryRunner.query(`DROP TYPE "public"."transport_status_history_fromstatus_enum"`);
    await queryRunner.query(`DROP TYPE "public"."transport_requests_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."transport_requests_transporttype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."transport_requests_priority_enum"`);
    await queryRunner.query(`DROP TYPE "public"."referral_attachments_kind_enum"`);
    await queryRunner.query(`DROP TYPE "public"."referral_outcomes_category_enum"`);
    await queryRunner.query(`DROP TYPE "public"."referral_status_history_tostatus_enum"`);
    await queryRunner.query(`DROP TYPE "public"."referral_status_history_fromstatus_enum"`);
    await queryRunner.query(`DROP TYPE "public"."facility_services_availability_enum"`);
    await queryRunner.query(`DROP TYPE "public"."facilities_emergencyavailability_enum"`);
    await queryRunner.query(`DROP TYPE "public"."facilities_type_enum"`);

    // Values added to existing enum types are intentionally left in place:
    // PostgreSQL cannot remove enum values without rewriting every dependent
    // column, and leaving them is harmless for a rolled-back application.
  }
}
