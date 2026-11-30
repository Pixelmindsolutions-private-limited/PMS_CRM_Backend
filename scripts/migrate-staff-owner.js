const dotenv = require('dotenv');
const mongoose = require('mongoose');
const readline = require('readline');
const Admin = require('../models/Admin');
const { Staff } = require('../models/Staff');

dotenv.config();

const prompt = (rl, message) =>
  new Promise((resolve) => rl.question(message, (answer) => resolve(answer.trim())));

const migrateStaffOwner = async () => {
  if (!process.stdin.isTTY) {
    throw new Error('Run this command from an interactive terminal');
  }

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  try {
    const email = (await prompt(rl, 'Organization admin email: ')).toLowerCase();
    const admin = await Admin.findOne({ email, role: 'admin' }).select(
      '_id name email'
    );

    if (!admin) {
      throw new Error('No organization admin found for that email');
    }

    const unassignedFilter = {
      $or: [
        { ownerAdminId: null },
        { ownerAdminId: { $exists: false } }
      ]
    };
    const [unassignedCount, assignedCount] = await Promise.all([
      Staff.countDocuments(unassignedFilter),
      Staff.countDocuments({ ownerAdminId: admin._id })
    ]);

    console.log(`Target admin: ${admin.name} (${admin.email})`);
    console.log(`Unassigned staff to migrate: ${unassignedCount}`);
    console.log(`Staff already assigned to this admin: ${assignedCount}`);

    if (unassignedCount === 0) {
      console.log('No unassigned staff records need migration.');
      return;
    }

    const confirmation = await prompt(
      rl,
      'Type ASSIGN to assign all unassigned staff to this admin: '
    );
    if (confirmation !== 'ASSIGN') {
      console.log('Migration cancelled; no records were changed.');
      return;
    }

    const result = await Staff.updateMany(unassignedFilter, {
      $set: { ownerAdminId: admin._id }
    });

    console.log(`Assigned ${result.modifiedCount} staff records to ${admin.email}.`);
  } finally {
    rl.close();
  }
};

migrateStaffOwner()
  .catch((error) => {
    console.error(`Staff owner migration failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
