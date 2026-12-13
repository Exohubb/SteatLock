/**
 * Seeds the database with realistic demo data. Event dates are generated
 * relative to the current time, so upcoming events stay upcoming no
 * matter when a reviewer runs this. Run with: npm run prisma:seed
 */
import "dotenv/config";
import bcrypt from "bcrypt";
import { PrismaClient, EventCategory } from "@prisma/client";

const prisma = new PrismaClient();

const DAY = 24 * 60 * 60 * 1000;
function daysFromNow(days: number) {
  return new Date(Date.now() + days * DAY);
}

async function upsertDemoUser(email: string, name: string, password: string, role: "CUSTOMER" | "ADMIN") {
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name, passwordHash, role },
  });
}

async function main() {
  await upsertDemoUser("admin@seatlock.dev", "SeatLock Admin", "ChangeThisPassword123!", "ADMIN");
  await upsertDemoUser("demo@seatlock.dev", "Demo Customer", "DemoPassword123!", "CUSTOMER");

  const events: Array<{
    code: string;
    name: string;
    description: string;
    venue: string;
    category: EventCategory;
    startsAt: Date;
    priceMinor: number;
    totalCapacity: number;
    availableSeats: number;
  }> = [
    {
      code: "INDIE-ANTHEMS-26",
      name: "Indie Anthems Live",
      description: "An evening of indie rock from four touring acts on one open-air stage.",
      venue: "Riverside Amphitheatre",
      category: EventCategory.CONCERT,
      startsAt: daysFromNow(18),
      priceMinor: 199900,
      totalCapacity: 400,
      availableSeats: 400,
    },
    {
      code: "DEVSUMMIT-26",
      name: "DevSummit 2026",
      description: "A single-track conference on building reliable backend systems.",
      venue: "Grand Convention Centre, Hall B",
      category: EventCategory.CONFERENCE,
      startsAt: daysFromNow(32),
      priceMinor: 349900,
      totalCapacity: 250,
      availableSeats: 25,
    },
    {
      code: "CITY-DERBY-26",
      name: "City Derby Finals",
      description: "The season-deciding local football derby.",
      venue: "Union Sports Arena",
      category: EventCategory.SPORTS,
      startsAt: daysFromNow(9),
      priceMinor: 89900,
      totalCapacity: 1000,
      availableSeats: 1000,
    },
    {
      code: "STANDUP-NIGHT-26",
      name: "Stand-Up Night: Unfiltered",
      description: "Four comedians, one mic, no safety net.",
      venue: "The Laughing Room",
      category: EventCategory.OTHER,
      startsAt: daysFromNow(6),
      priceMinor: 59900,
      totalCapacity: 120,
      availableSeats: 0,
    },
    {
      code: "HAMLET-REIMAGINED-26",
      name: "Hamlet, Reimagined",
      description: "A stripped-back, modern-dress staging of Shakespeare's tragedy.",
      venue: "Lakeside Playhouse",
      category: EventCategory.THEATRE,
      startsAt: daysFromNow(21),
      priceMinor: 129900,
      totalCapacity: 180,
      availableSeats: 180,
    },
    {
      code: "CLAYWORKS-WORKSHOP-26",
      name: "Clayworks Pottery Workshop",
      description: "A hands-on half-day pottery wheel workshop for beginners.",
      venue: "Clayworks Studio",
      category: EventCategory.WORKSHOP,
      startsAt: daysFromNow(4),
      priceMinor: 149900,
      totalCapacity: 16,
      availableSeats: 3,
    },
    {
      code: "JAZZ-AT-DUSK-26",
      name: "Jazz at Dusk",
      description: "A quartet playing standards as the sun goes down over the harbour.",
      venue: "Harbourfront Pavilion",
      category: EventCategory.CONCERT,
      startsAt: daysFromNow(45),
      priceMinor: 179900,
      totalCapacity: 300,
      availableSeats: 300,
    },
    {
      code: "RETRO-FEST-25",
      name: "Retro Fest",
      description: "A nostalgia-themed festival that already took place.",
      venue: "Old Mill Grounds",
      category: EventCategory.CONCERT,
      startsAt: daysFromNow(-10),
      priceMinor: 99900,
      totalCapacity: 500,
      availableSeats: 120,
    },
  ];

  for (const event of events) {
    await prisma.event.upsert({ where: { code: event.code }, update: {}, create: event });
  }

  console.log(`Seeded ${events.length} events and 2 demo users.`);
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
