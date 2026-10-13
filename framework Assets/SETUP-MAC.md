# Playwright Workspace Setup Guide — macOS

This guide walks you through setting up the Data-Driven Playwright POM framework on a macOS machine using Terminal.

## 1. Prerequisites
Ensure you have **Node.js LTS (v20 or higher)** installed. You can install it via the official website installer or using Homebrew.

To check if Node.js and npm are installed, run:
```bash
node -v
npm -v
```

## 2. Framework Creation Steps

### Step 1: Create the Project Directory
Open **Terminal** and run the following commands to create your workspace:
```bash
mkdir playwright-excel-framework
cd playwright-excel-framework
```

### Step 2: Initialize Playwright Engine
Run the native Playwright initializer:
```bash
npm init playwright@latest
```
**Select the following configuration prompts:**
* Choose **JavaScript** (or TypeScript depending on choice)
* Where to put your end-to-end tests: **tests**
* Add a GitHub Actions workflow? **false** (we use a custom CI pipeline script)
* Install Playwright browsers? **true**

### Step 3: Install Excel Support
Install the SheetJS dependency to handle `.xlsx` file manipulation:
```bash
npm install xlsx
```

### Step 4: Generate Page Object and Data Directories
Run a combined recursive command to establish your custom directories:
```bash
mkdir -p src/pages src/utils src/test-data
```

## 3. Execution Commands
* **Run all tests:** `npx playwright test`
* **Run in interactive UI Mode:** `npx playwright test --ui`
* **View execution HTML reports:** `npx playwright show-report`
