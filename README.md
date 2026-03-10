# Her Financial Journey - Backend API

Welcome to the backend for **Her Financial Journey**, a mobile application designed to empower women on their path to financial literacy and independence. This document serves as a comprehensive guide to the project, explaining its purpose, architecture, and code.

## 1. Project Overview

This project is the server-side application (the "backend") that powers the "Her Financial Journey" mobile app. It's responsible for all the "behind-the-scenes" work that the app needs to function.

### What does a backend do?
Imagine you're using a social media app. When you post a photo, the app sends it to a server. The server saves the photo, links it to your profile, and then sends it to your friends' phones. Our backend does similar things for financial data:

-   **Handles User Data**: Manages user accounts, including sign-up, login, and profile information.
-   **Stores Information Securely**: Connects to a database to save and retrieve all user data, like budget items or questionnaire answers.
-   **Processes Business Logic**: Implements the core rules and features of the app, such as calculating net worth or checking subscription status.
-   **Communicates with Other Services**: Integrates with third-party services like RevenueCat for subscriptions and SendGrid for sending emails.

---

## 2. Core Features

This backend supports the following key features of the mobile app:

-   **User Authentication**: Secure sign-up and login using email/password, as well as social providers (Google, Apple). It uses JSON Web Tokens (JWT) to keep users logged in securely.
-   **User Profile Management**: Allows users to view and update their profile information.
-   **Financial Tracking**:
    -   **Budgeting**: Users can create and manage monthly budgets, categorizing their income and expenses.
    -   **Net Worth**: Users can track their assets (what they own) and liabilities (what they owe) to see their net worth over time.
-   **Onboarding Questionnaire**: A guided questionnaire to help new users set up their financial profile.
-   **Subscription Management**: Integrates with **RevenueCat** to handle premium subscriptions, unlocking special features in the app. This includes processing purchases, checking subscription status, and handling renewals.
-   **Action & Error Logging**: Keeps a log of important user actions and any errors that occur for debugging and monitoring.

---

## 3. Tech Stack

This project is built with modern and widely-used technologies. Understanding them is key to understanding the code.

-   **Language**: **TypeScript**
    -   *What it is*: A superset of JavaScript that adds static types.
    -   *Why it's used*: Types help prevent common bugs by ensuring we're using data correctly (e.g., you can't accidentally treat a number as text). This makes the code more robust and easier to understand, especially in larger projects.

-   **Runtime Environment**: **Node.js**
    -   *What it is*: A program that allows you to run JavaScript/TypeScript code on a server.
    -   *Why it's used*: It's fast, efficient, and has a massive ecosystem of open-source packages (libraries) that we can use.

-   **Web Framework**: **Express.js**
    -   *What it is*: A minimal and flexible framework for building web applications and APIs in Node.js.
    -   *Why it's used*: It provides a simple way to define API routes (the URLs the app communicates with) and handle incoming requests and outgoing responses.

-   **Database**: **MongoDB** with **Mongoose**
    -   *What it is*: MongoDB is a NoSQL database that stores data in flexible, JSON-like documents. Mongoose is a library that makes it easier to work with MongoDB from Node.js.
    -   *Why it's used*: Its flexible schema is great for evolving applications. Mongoose provides a structured way to model our data (see the `src/models` directory).

-   **Authentication**: **JSON Web Tokens (JWT)**
    -   *What it is*: A standard for creating access tokens. After a user logs in, the server creates a signed JWT and sends it to the app. The app then includes this token in future requests to prove that the user is authenticated.
    -   *Why it's used*: It's a stateless and secure way to handle user sessions without needing to store session data on the server.

-   **Subscription Service**: **RevenueCat**
    -   *What it is*: A service that simplifies implementing in-app purchases and subscriptions.
    -   *Why it's used*: It handles all the complex interactions with the Apple App Store and Google Play Store, providing a unified way to check subscription status, process renewals, and handle webhooks.

-   **Email Service**: **SendGrid**
    -   *What it is*: A cloud-based service for sending emails.
    -   *Why it's used*: Used for sending transactional emails, such as email verification links or password reset instructions.

-   **Deployment**: **Heroku** (inferred from `Procfile`)
    -   *What it is*: A cloud platform that makes it easy to deploy, manage, and scale applications. The `Procfile` tells Heroku how to run the application.

---

## 4. Project Structure Explained

Understanding the folder structure is the best way to learn where to find and add code.

```
src/
├── app.ts                # Main entry point. Configures and starts the server.
├── config/               # Configuration files (if any).
├── controllers/          # Contains the core logic for each API route.
├── middlewares/          # Code that runs *between* a request and a response.
├── models/               # Defines the structure of our database data (Mongoose schemas).
├── routes/               # Defines the API endpoints (URLs).
├── services/             # Logic for communicating with external services (e.g., RevenueCat, S3).
├── types/                # Custom TypeScript type definitions.
└── validators/           # Code for validating incoming request data.
```

### A Deeper Look:

-   `src/app.ts`: This is where everything starts. It sets up middleware (like `cors`, `helmet` for security), connects to the MongoDB database, and tells Express to use the routes defined in `src/routes/`.

-   `src/routes/`: This folder defines all the API URLs.
    -   `base.routes.ts` is the main router that combines all other route files.
    -   Files like `subscription.routes.ts` define specific endpoints (e.g., `GET /status`, `POST /sync`). They link a URL to a specific function in a controller.

-   `src/controllers/`: This is where the "thinking" happens.
    -   When a request comes in for `GET /api/v1/subscriptions/status`, the router calls the `getSubscriptionStatus` function in `subscription.controller.ts`.
    -   This function contains the logic to fetch data from the database, call other services, and send a response back to the app.

-   `src/models/`: This folder defines how our data is structured in the database.
    -   For example, `user.ts` defines the `userSchema`, which specifies that a user must have an `email`, a `password`, a `name`, etc. Mongoose uses these schemas to interact with the database.

-   `src/middlewares/`: These are functions that can process a request before it reaches the controller.
    -   A great example is `auth.middleware.ts`. It checks for a valid JWT in the request headers. If the token is valid, it attaches the user's data to the request and passes it to the controller. If not, it sends a "401 Unauthorized" error, protecting the route.

-   `src/services/`: This folder isolates logic for talking to external APIs.
    -   `revenuecat.service.ts` contains all the code for making API calls to RevenueCat. This is good practice because if we ever needed to change our subscription provider, we would only need to update the code in this one place.

---

## 5. How It Works: A Request's Journey

Let's trace the path of a request to `GET /api/v1/subscriptions/status` to see how all the pieces fit together.

1.  **The Request**: The mobile app sends a GET request to your server at `http://your-api-url.com/api/v1/subscriptions/status`. It includes the user's JWT in an `Authorization` header.

2.  **Entry Point (`app.ts`)**: The Express server receives the request. It passes through initial middleware (like `cors`, `helmet`).

3.  **Routing (`base.routes.ts` -> `subscription.routes.ts`)**:
    -   The main router sees the `/api/v1/subscriptions` part of the URL and passes the request to the `subscriptionRoutes` router.
    -   The `subscriptionRoutes` router sees the `/status` part and finds the matching route definition: `router.get('/status', auth, getSubscriptionStatus)`.

4.  **Middleware (`auth.middleware.ts`)**:
    -   Because `auth` is listed before the controller, it runs first.
    -   It extracts the JWT from the `Authorization` header.
    -   It verifies the token. If valid, it fetches the user's details from the `users` collection in MongoDB and attaches them to the `req` object (as `req.user`).
    -   It calls `next()` to pass control to the next function in line: the controller.

5.  **Controller (`subscription.controller.ts`)**:
    -   The `getSubscriptionStatus` function is executed.
    -   It accesses the authenticated user's ID from `req.user._id`.
    -   It queries the `subscriptions` collection in the database to find an active subscription for that user.
    -   If it doesn't find one, it calls the `revenueCatService` to check with RevenueCat directly, providing a real-time check.
    -   Based on what it finds, it constructs a JSON response object (e.g., `{ hasSubscription: true, ... }`).
    -   It uses the `sendResponse` utility to send this JSON object back to the mobile app with a 200 OK status code.

6.  **The Response**: The mobile app receives the JSON response and updates its UI to show the user's subscription status.

---

## 6. Getting Started Locally

To run this project on your own machine, follow these steps.

### Prerequisites
-   [Node.js](https://nodejs.org/en/) (version 20 or later recommended)
-   A MongoDB database. You can use a free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cloud instance.

### Setup
1.  **Clone the repository**:
    ```bash
    git clone <your-repository-url>
    cd her-financial-journey-backend
    ```

2.  **Install dependencies**:
    ```bash
    npm install
    ```

3.  **Create a `.env` file**:
    -   This project uses a `.env` file to store environment variables (like database connection strings and API keys).
    -   Create a file named `.env` in the root of the project.
    -   Copy the contents of the existing `.env` file (or an example file if one exists) into your new file.
    -   **Crucially, update the `MONGO_URI`** with the connection string for your own MongoDB database.
    -   Fill in other keys like `REVENUECAT_SECRET_KEY` with your own development keys.

4.  **Run the development server**:
    ```bash
    npm run dev
    ```
    -   This command uses `tsx` to compile and run the TypeScript code in watch mode.
    -   The server will automatically restart whenever you save a file, making development fast and easy.
    -   You should see logs in your terminal indicating that the server is running and connected to MongoDB.

You are now ready to start developing and testing the API! You can use a tool like [Postman](https://www.postman.com/) to send requests to your local server (e.g., `http://localhost:8000/api/v1/...`).
