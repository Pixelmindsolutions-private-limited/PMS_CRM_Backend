const dotenv = require('dotenv');
const mongoose = require('mongoose');
const readline = require('readline');
const Admin = require('../models/Admin');

dotenv.config();

const prompt = (rl, message) =>
  new Promise((resolve) => rl.question(message, (answer) => resolve(answer.trim())));

const promptHidden = (message) =>
  new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== 'function') {
      reject(new Error('Run this command from an interactive terminal'));
      return;
    }

    readline.emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    process.stdout.write(message);

    let value = '';
    const finish = (error) => {
      input.off('keypress', onKeypress);
      input.setRawMode(false);
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };

    const onKeypress = (character, key) => {
      if (key && key.ctrl && key.name === 'c') {
        finish(new Error('Cancelled'));
      } else if (key && (key.name === 'return' || key.name === 'enter')) {
        finish();
      } else if (key && key.name === 'backspace') {
        value = value.slice(0, -1);
      } else if (character && !(key && (key.ctrl || key.meta))) {
        value += character;
      }
    };

    input.on('keypress', onKeypress);
  });

const createSuperAdmin = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }

  await mongoose.connect(process.env.MONGODB_URI);

  if (await Admin.exists({ role: 'super_admin' })) {
    throw new Error('A super admin already exists');
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const name = (await prompt(rl, 'Name: ')) || 'Super Admin';
  const email = (await prompt(rl, 'Email: ')).toLowerCase();
  rl.close();

  const password = await promptHidden('Password (minimum 12 characters): ');
  const passwordConfirmation = await promptHidden('Confirm password: ');

  if (password.length < 12) {
    throw new Error('Password must be at least 12 characters long');
  }
  if (password !== passwordConfirmation) {
    throw new Error('Passwords do not match');
  }

  const admin = await Admin.create({
    name,
    email,
    password,
    role: 'super_admin',
    isActive: true,
    isEmailVerified: true
  });

  console.log(`Created super admin account for ${admin.email}`);
};

createSuperAdmin()
  .catch((error) => {
    console.error(`Super admin creation failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
