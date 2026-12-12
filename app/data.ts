export type Issue = {
  id: string;
  number: number;
  title: string;
  labels: string[];
  category: "Good first issue" | "Bug" | "Help wanted" | "Documentation" | "Enhancement";
  comments: number;
  updated: string;
  readiness: number;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  url: string;
  problem: string;
  task: string;
  investigate: string[];
  success: string;
  factors: { label: string; value: number }[];
};

export type Repo = {
  slug: string;
  name: string;
  owner: string;
  description: string;
  languages: { name: string; pct: number; color: string }[];
  activity: number[];
  issues: Issue[];
};

const factors = (clarity: number, repro: number, scope: number, activity: number) => [
  { label: "Problem clarity", value: clarity },
  { label: "Reproducibility", value: repro },
  { label: "Scope control", value: scope },
  { label: "Maintainer activity", value: activity },
];

export const repos: Repo[] = [
  {
    slug: "supabase/supabase",
    name: "supabase",
    owner: "supabase",
    description: "The Postgres development platform. Build in a weekend, scale to millions.",
    languages: [
      { name: "TypeScript", pct: 62, color: "#3178c6" },
      { name: "PLpgSQL", pct: 18, color: "#336791" },
      { name: "Go", pct: 9, color: "#00add8" },
      { name: "Other", pct: 11, color: "#5b6b72" },
    ],
    activity: [22, 30, 26, 38, 34, 46, 42, 55, 49, 63, 58, 71],
    issues: [
      {
        id: "supabase-53401",
        number: 53401,
        title: "Update docs: fix grammar errors, typos and unclear wording in dashboard errors article",
        labels: ["documentation", "good first issue"],
        category: "Documentation",
        comments: 7,
        updated: "18 Nov 2026",
        readiness: 92,
        difficulty: "Beginner",
        url: "https://github.com/supabase/supabase/issues/53401",
        problem: "A knowledge base article about dashboard errors when managing users contains typos, grammar errors and unclear wording.",
        task: "Edit the article text for correctness and clarity without changing its technical meaning.",
        investigate: ["The linked knowledge base article", "Supabase docs style guide", "Similar troubleshooting articles for tone"],
        success: "The article reads cleanly, every correction is accurate, and no troubleshooting step changes meaning.",
        factors: factors(96, 90, 98, 84),
      },
      {
        id: "supabase-6435",
        number: 6435,
        title: "Allow newlines in SMS OTP template",
        labels: ["enhancement", "good first issue", "awaiting details"],
        category: "Enhancement",
        comments: 75,
        updated: "7 Dec 2026",
        readiness: 58,
        difficulty: "Intermediate",
        url: "https://github.com/supabase/supabase/issues/6435",
        problem: "SMS OTP templates cannot contain newlines, which blocks formats like the WebOTP API expects on mobile.",
        task: "Allow newline characters in the OTP template while keeping existing templates valid.",
        investigate: ["Auth SMS template validation", "Dashboard template editor", "The long discussion thread for open questions"],
        success: "A template with newlines saves and sends correctly, and existing single line templates still work.",
        factors: factors(64, 70, 52, 46),
      },
    ],
  },
  {
    slug: "freeCodeCamp/freeCodeCamp",
    name: "freeCodeCamp",
    owner: "freeCodeCamp",
    description: "freeCodeCamp.org's open source codebase and curriculum. Learn to code for free.",
    languages: [
      { name: "TypeScript", pct: 54, color: "#3178c6" },
      { name: "JavaScript", pct: 28, color: "#f1e05a" },
      { name: "CSS", pct: 10, color: "#563d7c" },
      { name: "Other", pct: 8, color: "#5b6b72" },
    ],
    activity: [40, 36, 48, 44, 58, 52, 66, 61, 74, 69, 82, 78],
    issues: [
      {
        id: "fcc-70497",
        number: 70497,
        title: "Quiz score is not announced to screen reader users after finishing a quiz",
        labels: ["help wanted", "scope: a11y", "platform: learn"],
        category: "Help wanted",
        comments: 10,
        updated: "6 Dec 2026",
        readiness: 88,
        difficulty: "Beginner",
        url: "https://github.com/freeCodeCamp/freeCodeCamp/issues/70497",
        problem: "After finishing a quiz, the score message is shown on screen but never announced to screen reader users.",
        task: "Make the quiz result an accessible live region so assistive technology announces the score.",
        investigate: ["Quiz result component in the learn client", "Existing aria-live patterns in the codebase", "How other score messages are announced"],
        success: "Finishing a quiz announces the score through a screen reader, with no visual change for sighted users.",
        factors: factors(94, 92, 86, 80),
      },
      {
        id: "fcc-71819",
        number: 71819,
        title: "Daily coding challenge calendar hides challenge details from screen readers",
        labels: ["help wanted", "scope: a11y", "platform: learn"],
        category: "Help wanted",
        comments: 5,
        updated: "8 Dec 2026",
        readiness: 82,
        difficulty: "Intermediate",
        url: "https://github.com/freeCodeCamp/freeCodeCamp/issues/71819",
        problem: "Calendar day links set an aria-label that overrides the accessible name, hiding challenge details from screen readers. The fetch also lacks a response.ok check.",
        task: "Fix the accessible name of calendar day links and add the missing HTTP error check.",
        investigate: ["client/src/components/daily-coding-challenge/calendar-day.tsx", "Challenge data fetching for the calendar", "Accessibility tests for the learn platform"],
        success: "Screen readers announce the date and challenge details, and failed requests surface an error state.",
        factors: factors(90, 84, 78, 76),
      },
      {
        id: "fcc-71918",
        number: 71918,
        title: "Debugging a Registration Form step 1 rejects a semicolonless final declaration",
        labels: ["help wanted", "scope: curriculum"],
        category: "Bug",
        comments: 3,
        updated: "11 Dec 2026",
        readiness: 74,
        difficulty: "Beginner",
        url: "https://github.com/freeCodeCamp/freeCodeCamp/issues/71918",
        problem: "A valid JavaScript statement without a trailing semicolon fails the step 1 test case in the registration form workshop.",
        task: "Loosen the curriculum test so semicolonless declarations pass while wrong code still fails.",
        investigate: ["The workshop step test file", "How similar steps match learner code", "Curriculum test conventions"],
        success: "The reported code passes step 1, and incorrect code still fails with a helpful hint.",
        factors: factors(82, 88, 72, 54),
      },
    ],
  },
  {
    slug: "zulip/zulip",
    name: "zulip",
    owner: "zulip",
    description: "Zulip is an open source team chat app designed to keep both live and asynchronous conversations organized.",
    languages: [
      { name: "Python", pct: 46, color: "#3572a5" },
      { name: "TypeScript", pct: 38, color: "#3178c6" },
      { name: "CSS", pct: 9, color: "#563d7c" },
      { name: "Other", pct: 7, color: "#5b6b72" },
    ],
    activity: [18, 24, 21, 30, 28, 36, 33, 44, 40, 52, 47, 59],
    issues: [
      {
        id: "zulip-34985",
        number: 34985,
        title: "Only a few emojis can be set for user status with plain text emoji theme",
        labels: ["bug", "help wanted", "area: emoji"],
        category: "Bug",
        comments: 48,
        updated: "10 Dec 2026",
        readiness: 78,
        difficulty: "Intermediate",
        url: "https://github.com/zulip/zulip/issues/34985",
        problem: "With the plain text emoji theme, changing the user status emoji only works for predefined statuses. Other emojis fail with a 404.",
        task: "Fix the emoji code sent to the server so any emoji can be set as a status under the plain text theme.",
        investigate: ["Status emoji picker code", "The emoji_code request parameter", "Plain text emoji theme handling"],
        success: "Any emoji can be set as a user status under every emoji theme, with no 404 responses.",
        factors: factors(84, 86, 66, 76),
      },
      {
        id: "zulip-34006",
        number: 34006,
        title: "Improve how message move history is displayed",
        labels: ["help wanted", "area: message-editing", "UX"],
        category: "Help wanted",
        comments: 50,
        updated: "10 Dec 2026",
        readiness: 76,
        difficulty: "Intermediate",
        url: "https://github.com/zulip/zulip/issues/34006",
        problem: "The move and edit history overlay does not clearly show where a message was moved from and to.",
        task: "Show moved from and moved to locations as channel and topic links in the history overlay, following the issue checklist.",
        investigate: ["Message history overlay component", "The checklist in the issue body", "Existing channel and topic link rendering"],
        success: "Every item on the issue checklist renders correctly in the history overlay.",
        factors: factors(80, 72, 70, 82),
      },
    ],
  },
  {
    slug: "appwrite/appwrite",
    name: "appwrite",
    owner: "appwrite",
    description: "Build like a team of hundreds. Open source backend platform for web, mobile and Flutter developers.",
    languages: [
      { name: "PHP", pct: 58, color: "#4f5d95" },
      { name: "TypeScript", pct: 24, color: "#3178c6" },
      { name: "Dart", pct: 8, color: "#00b4ab" },
      { name: "Other", pct: 10, color: "#5b6b72" },
    ],
    activity: [26, 22, 34, 31, 42, 38, 50, 46, 57, 53, 64, 60],
    issues: [
      {
        id: "appwrite-8139",
        number: 8139,
        title: "Enhancement: support Vonage Messages API for messaging",
        labels: ["enhancement", "help wanted", "product / messaging"],
        category: "Enhancement",
        comments: 8,
        updated: "11 Dec 2026",
        readiness: 64,
        difficulty: "Advanced",
        url: "https://github.com/appwrite/appwrite/issues/8139",
        problem: "Appwrite Messaging does not support Vonage's Messages API, which covers SMS, WhatsApp, Messenger, Viber and MMS.",
        task: "Add a Vonage Messages API provider adapter following the existing messaging provider pattern.",
        investigate: ["Existing SMS provider adapters", "utopia-php/messaging library structure", "Provider configuration and tests"],
        success: "Messages send through Vonage across its channels, with tests matching other providers.",
        factors: factors(76, 60, 48, 72),
      },
    ],
  },
];
