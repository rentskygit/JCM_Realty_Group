// Base de conocimiento del asistente (migrada de config/chatbot.php de Laravel).
// Se usa como respaldo cuando OpenAI no está configurado o falla, y como contexto del prompt.
// Solo información pública: nunca datos de usuarios ni notas internas.

export type ChatAction = { label: string; url: string };
export type ChatReply = {
  message: string;
  quickReplies: string[];
  actions: ChatAction[];
  /** "ai" = respondió OpenAI; si falta, respondió el modo básico por palabras clave */
  mode?: "ai";
  /** Solo para el Super Admin: por qué el asistente no está usando la IA */
  notice?: string;
};
type Entry = {
  id: string;
  keywords: string[];
  answer: string;
  quickReplies?: string[];
  actions?: ChatAction[];
};

export const CHAT_BOT_NAME = "JCM Assistant";
export const CHAT_CONTACT_EMAIL = "agonzalez@jcmrealtygroup.com";
export const CHAT_WELCOME: ChatReply = {
  message:
    "Hi! 👋 I'm here to help you with apartments, requirements, and the rental process. What can I help you with?",
  quickReplies: [
    "Show available apartments",
    "How do I apply?",
    "Pet policy",
    "Requirements to qualify",
    "Contact info",
  ],
  actions: [],
};
export const CHAT_FALLBACK: ChatReply = {
  message:
    "I'm not sure about that yet. You can browse our apartments or reach out to our team directly — we reply within 24 hours.",
  quickReplies: [],
  actions: [
    { label: "Browse apartments", url: "/apartments" },
    { label: "Contact team", url: `mailto:${CHAT_CONTACT_EMAIL}` },
  ],
};

export const CHAT_ENTRIES: Entry[] = [
  {
    id: "greeting",
    keywords: ["hi", "hello", "hey", "hola", "good morning", "good afternoon", "good evening"],
    answer:
      "Hello! I can help you with:\n• Finding an apartment\n• The qualification and application process\n• Requirements and pet policies\n• Contact information\n\nWhat would you like to know?",
    quickReplies: ["Show available apartments", "How do I apply?", "Pet policy", "Contact info"],
  },
  {
    id: "apartments_list",
    keywords: [
      "apartments",
      "apartment",
      "listing",
      "listings",
      "available",
      "properties",
      "browse",
      "show me apartments",
      "what apartments",
    ],
    answer:
      "Browse all our available apartments at /apartments. You can filter by category and location, and view each one on the map.",
    actions: [{ label: "Browse apartments", url: "/apartments" }],
    quickReplies: ["What are the requirements?", "Pet policy", "How do I apply?"],
  },
  {
    id: "apartments_count",
    keywords: [
      "how many apartments",
      "how many properties",
      "total apartments",
      "how many listings",
    ],
    answer: "__APARTMENT_COUNT__",
    actions: [{ label: "See all apartments", url: "/apartments" }],
  },
  {
    id: "price_range",
    keywords: [
      "price range",
      "how much",
      "rent cost",
      "average rent",
      "starting price",
      "cheapest",
      "most expensive",
    ],
    answer: "__PRICE_RANGE__",
    actions: [{ label: "See listings", url: "/apartments" }],
  },
  {
    id: "how_to_apply",
    keywords: [
      "how do i apply",
      "apply",
      "application",
      "application process",
      "how to apply",
      "submit application",
    ],
    answer:
      "Here's how the rental process works:\n\n1. Browse our available apartments.\n2. Complete a qualification — a quick form to confirm your budget and rental history.\n3. Submit an application for the property you're interested in.\n4. Get approved — our team reviews your file and reaches out to schedule a showing.\n\nEverything is done online, and your progress is saved as you go.",
    actions: [
      { label: "Start qualification", url: "/qualifications" },
      { label: "Start application", url: "/applications" },
    ],
    quickReplies: ["What are the requirements?", "How long does it take?"],
  },
  {
    id: "qualification_info",
    keywords: ["qualification", "qualify", "what is qualification", "qualification form"],
    answer:
      "A qualification is a short form we use to understand your housing needs, budget, and rental history. It usually takes 5–10 minutes. Once submitted, it helps us match you with the right apartments and speeds up the application process.",
    actions: [{ label: "Go to qualification", url: "/qualifications" }],
  },
  {
    id: "application_info",
    keywords: ["application", "what is application", "rental application", "application form"],
    answer:
      "The rental application is a detailed form that covers your contact info, residential history, employment, income, references, and any co-applicants or pets. You can save your progress and come back anytime.",
    actions: [{ label: "Go to application", url: "/applications" }],
  },
  {
    id: "how_long_apply",
    keywords: [
      "how long",
      "how many days",
      "approval time",
      "wait time",
      "when approved",
      "response time",
    ],
    answer:
      "Once you submit your application, our team reviews it within 24 hours and reaches out to schedule a showing if it's a good fit. The full process — from application to move-in — typically takes 3–7 days depending on the property and availability.",
    quickReplies: ["How do I apply?", "What are the requirements?"],
  },
  {
    id: "requirements",
    keywords: [
      "requirements",
      "qualify",
      "credit score",
      "income required",
      "minimum income",
      "credit check",
      "screening",
    ],
    answer:
      "To qualify, applicants typically need:\n\n• Combined gross monthly income of at least 3× the monthly rent\n• Credit and background screening for all adult applicants\n• Positive rental history (landlord references preferred)\n• No recent evictions (case-by-case for older ones)\n\nAll criteria are applied consistently to every applicant, in compliance with fair housing laws.",
    quickReplies: ["How do I apply?", "Pet policy", "Contact info"],
  },
  {
    id: "income_requirement",
    keywords: [
      "income requirement",
      "how much income",
      "salary required",
      "how much do i need to make",
      "3x rent",
      "3 times rent",
    ],
    answer:
      "Most of our properties require a combined gross monthly income of at least 3× the monthly rent. For example, a $2,500/month apartment would require at least $7,500/month in household income. Each listing page shows its specific requirement.",
  },
  {
    id: "pet_policy",
    keywords: [
      "pet",
      "pets",
      "pet policy",
      "dog",
      "dogs",
      "cat",
      "cats",
      "pet friendly",
      "pet-friendly",
      "mascota",
    ],
    answer:
      "Pet policies vary by property — most of our listings are pet-friendly with some restrictions.\n\n• Cats: usually allowed\n• Small dogs: allowed with weight limits (often up to 25 lbs)\n• Large dogs: property-specific\n• Maximum number of pets: property-specific\n\nEach apartment listing shows its exact pet policy.",
    quickReplies: ["Show available apartments", "Requirements to qualify"],
  },
  {
    id: "eviction_policy",
    keywords: ["eviction", "evicted", "eviction history", "past eviction"],
    answer:
      "Evictions are reviewed case-by-case. We consider the age and circumstances. Evictions more than 5 years old typically carry less weight. Each property listing shows its specific screening criteria.",
    quickReplies: ["Requirements to qualify", "Contact info"],
  },
  {
    id: "deposit",
    keywords: ["deposit", "security deposit", "how much deposit", "move in cost", "move-in cost"],
    answer:
      "Security deposits vary by property and are listed on each apartment's detail page. Typically deposits are equal to one month's rent, sometimes with additional pet deposits. The exact amount is always shown before you apply.",
  },
  {
    id: "utilities",
    keywords: [
      "utilities",
      "water",
      "electricity",
      "gas",
      "internet",
      "trash",
      "who pays utilities",
      "included",
    ],
    answer:
      "Utilities vary by property. Each apartment listing shows exactly which utilities are included (if any) — such as water, trash, electricity, gas, or internet. Any utilities not listed as included are the tenant's responsibility.",
  },
  {
    id: "parking",
    keywords: ["parking", "parking spot", "garage", "car", "parking included", "carport"],
    answer:
      "Parking varies by property. Options include:\n• Garage (attached or detached)\n• Carport\n• Off-street parking\n• Street parking\n\nEach listing specifies the parking type and, if applicable, the assigned spot.",
  },
  {
    id: "contact",
    keywords: [
      "contact",
      "phone",
      "email",
      "reach out",
      "talk to someone",
      "contact you",
      "get in touch",
      "human",
    ],
    answer: `You can reach our team at ${CHAT_CONTACT_EMAIL}. We respond within 24 hours on business days.\n\nFor apartment-specific questions, open the property and use the "Schedule a showing" button.`,
    actions: [{ label: "Send email", url: `mailto:${CHAT_CONTACT_EMAIL}` }],
  },
  {
    id: "create_account",
    keywords: ["create account", "sign up", "register", "new account", "how do i sign up"],
    answer:
      "You can create a free account to track your qualification and application, save drafts, and get updates. Go to /register to create your account.",
    actions: [{ label: "Create account", url: "/register" }],
  },
  {
    id: "login",
    keywords: ["login", "sign in", "log in", "how do i log in", "forgot password"],
    answer:
      'You can sign in at /login. If you forgot your password, use the "Forgot password" link on the login page.',
    actions: [{ label: "Sign in", url: "/login" }],
  },
  {
    id: "profile",
    keywords: ["my profile", "profile", "my account", "change password", "update email"],
    answer:
      'Once signed in, open the account menu at the top-right and select "My profile" to update your name, email, phone, or password.',
  },
  {
    id: "about",
    keywords: ["about", "who are you", "what is jcm", "jcm realty", "about jcm", "company"],
    answer:
      "JCM Realty Group is a Boston-based rental agency helping tenants find quality apartments across Massachusetts. We focus on transparent listings, honest timelines, and responsive support throughout the rental process.",
  },
  {
    id: "locations",
    keywords: [
      "location",
      "locations",
      "where",
      "boston",
      "massachusetts",
      "area",
      "neighborhood",
      "neighborhoods",
    ],
    answer:
      "We serve Boston and the surrounding Massachusetts area — including Chelsea, Lynn, Cambridge, Revere, and others. The apartments page shows every property on the map.",
    actions: [{ label: "View on map", url: "/apartments" }],
  },
  {
    id: "virtual_tour",
    keywords: ["virtual tour", "video tour", "see video", "walkthrough", "photos"],
    answer:
      "Each apartment listing includes photos, and many have a virtual tour. Open the apartment detail page to see them.",
    actions: [{ label: "Browse apartments", url: "/apartments" }],
  },
  {
    id: "availability",
    keywords: [
      "available now",
      "when available",
      "move in date",
      "move-in date",
      "availability",
      "available date",
    ],
    answer:
      'Availability is shown on each apartment listing — either as "Available now" or with a specific move-in date. If you have a date in mind, mention it when scheduling a showing.',
  },
  {
    id: "showings",
    keywords: ["schedule showing", "showing", "tour", "visit", "see in person", "appointment"],
    answer:
      'To schedule a showing, open the apartment you\'re interested in and click "Schedule a showing" (up to 3 per day). Showings are usually available within 1–3 business days.',
  },
  {
    id: "thanks",
    keywords: ["thank", "thanks", "thank you", "cool", "great", "awesome", "perfect"],
    answer: "You're welcome! If you have any other questions, just ask. 😊",
  },
];

export function normalizeChatText(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Misma puntuación que el ChatbotController de Laravel.
export function findChatEntry(message: string): Entry | null {
  const normalized = normalizeChatText(message);
  const words = new Set(normalized.split(" "));
  let best: Entry | null = null;
  let bestScore = 0;
  for (const entry of CHAT_ENTRIES) {
    let score = 0;
    for (const keyword of entry.keywords) {
      const kw = normalizeChatText(keyword);
      if (!kw) continue;
      const parts = kw.split(" ");
      if (normalized === kw) score += 100;
      // Palabras cortas ("hi", "car") solo cuentan como palabra completa.
      // Las frases completas pesan más que una palabra suelta ("how many apartments" > "apartments").
      else if (kw.length <= 3 ? words.has(kw) : normalized.includes(kw))
        score += (parts.length > 1 ? 30 : 10) + kw.length;
      else if (parts.length > 1 && parts.every((p) => normalized.includes(p))) score += 5;
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  return bestScore > 0 ? best : null;
}

export type ChatStats = { count: number; minRent: number | null; maxRent: number | null };

export function formatUsd(value: number) {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export function keywordReply(message: string, stats: ChatStats): ChatReply {
  const entry = findChatEntry(message);
  if (!entry) return CHAT_FALLBACK;
  let answer = entry.answer;
  if (answer === "__APARTMENT_COUNT__") {
    answer =
      stats.count === 0
        ? "We don't have any apartments published right now — check back soon, or contact our team for upcoming listings."
        : `We currently have ${stats.count} ${stats.count === 1 ? "apartment" : "apartments"} available. Browse them all at /apartments.`;
  } else if (answer === "__PRICE_RANGE__") {
    if (stats.minRent === null || stats.maxRent === null) {
      answer =
        "Pricing is shown on each apartment listing. Browse /apartments to see current prices.";
    } else if (stats.minRent === stats.maxRent) {
      answer = `Our current listings are priced at ${formatUsd(stats.minRent)}/month. Browse /apartments to see details.`;
    } else {
      answer = `Our current apartments range from ${formatUsd(stats.minRent)} to ${formatUsd(stats.maxRent)} per month. Browse /apartments to filter by your budget.`;
    }
  }
  return { message: answer, quickReplies: entry.quickReplies ?? [], actions: entry.actions ?? [] };
}

export function suggestQuickReplies(message: string) {
  const msg = message.toLowerCase();
  if (/\b(apartment|listing|property|show me|browse)\b/.test(msg))
    return ["Requirements to qualify", "How do I apply?", "Pet policy"];
  if (/\b(apply|application)\b/.test(msg))
    return ["What are the requirements?", "How long does it take?", "Contact info"];
  if (/\bqualif\w*/.test(msg))
    return ["How do I apply?", "Requirements to qualify", "Show available apartments"];
  if (/\b(pet|cat|dog)\b/.test(msg))
    return ["Show available apartments", "Requirements to qualify", "Contact info"];
  if (/\b(contact|email|phone|reach)\b/.test(msg))
    return ["Show available apartments", "How do I apply?"];
  return [
    "Show available apartments",
    "How do I apply?",
    "Requirements to qualify",
    "Contact info",
  ];
}

export function suggestActions(response: string): ChatAction[] {
  const lower = response.toLowerCase();
  const actions: ChatAction[] = [];
  if (/\b(apartment|browse|listing|propert)\w*/.test(lower))
    actions.push({ label: "Browse apartments", url: "/apartments" });
  if (/\bqualif\w*/.test(lower))
    actions.push({ label: "Start qualification", url: "/qualifications" });
  if (/\b(application|apply)\b/.test(lower))
    actions.push({ label: "Start application", url: "/applications" });
  if (/\b(register|sign up|create account)\b/.test(lower))
    actions.push({ label: "Create account", url: "/register" });
  return actions.slice(0, 2);
}

// Limpia la respuesta del modelo: texto plano, sin HTML ni markdown.
export function cleanBotText(text: string) {
  return text
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*|__|`|^#+\s*/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 2500);
}

// Solo se permiten enlaces internos, correos y https.
export function safeChatUrl(url: string) {
  return /^(\/(?!\/)|mailto:|https:\/\/)/i.test(url) ? url : null;
}
