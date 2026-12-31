import { FiMessageCircle, FiUsers, FiCalendar, FiSend, FiClock, FiImage, FiType } from "react-icons/fi";

export const agents = [
  {
    id: "guest", name: "Guest AI", icon: FiMessageCircle, source: "Guest chat", owner: "Guest AI and CRM",
    operations: ["Answer from verified facts", "Clarify a question", "CRM handoff"],
    knowledge: "Published guest FAQs, location facts and approved booking links.",
    controls: "Manage the booking catalog, guidance and guided questions in Knowledge. CRM controls the widget and human transfers.",
    review: "Check prices, availability and the selected location before enabling central generation.",
  },
  {
    id: "staff", name: "Movira AI", icon: FiUsers, source: "Staff assistant", owner: "Admin service", ledger: "staff_assistant",
    operations: ["Help", "Report", "Clarify a follow-up"],
    knowledge: "Staff guides and FAQs for Help. Authorized live reporting APIs for reports.",
    controls: "Admin verifies permissions and selects the reporting scope. The platform records Help and Report usage.",
    review: "Compare planner intent, dates and filters before moving traffic. Report values stay in Admin.",
  },
  {
    id: "calendar", name: "Calendar AI", icon: FiCalendar, source: "Calendar administration", owner: "Movira AI platform",
    operations: ["New Year preview", "Regional holidays", "Annual marketing preview"],
    knowledge: "Location calendar, region and holiday rules. Fixed dates use calendar rules without an LLM.",
    controls: "The Calendar model generates four quarterly campaigns and eight promotions. Activation applies only to this location.",
    review: "Managers review proposals and save drafts in Calendar.",
  },
  {
    id: "crm", name: "CRM Marketing", icon: FiSend, source: "Campaign editor", owner: "CRM",
    operations: ["Email campaign draft"],
    knowledge: "Campaign brief, approved public facts and brand guidance.",
    controls: "The CRM model drafts email copy. Editing approved copy requires a new review.",
    review: "Managers review drafts in CRM. Generating a preview does not send a campaign.",
  },
  {
    id: "scheduling", name: "Scheduling AI", icon: FiClock, source: "Schedule editor", owner: "Workforce in Admin", ledger: "staff_scheduling",
    operations: ["Generate draft", "Review coverage exceptions"],
    knowledge: "Existing shifts and supplied roster, availability, holiday and demand data. Missing evidence remains unknown.",
    controls: "On roster-enabled locations FastAPI ranks eligible staff without a model call. Workforce rechecks assignments before saving drafts.",
    review: "Managers resolve gaps and approve the draft in Scheduling before publication.",
  },
  {
    id:"image", name:"Image Generation AI", icon:FiImage, source:"Product design", owner:"Catalog",
    operations:["Generate artwork","Use reference photos"], knowledge:"Location photo library and product rules.",
    controls:"Choose image models by product in Knowledge > Product design.", review:"Check photo accuracy before saving."
  },
  {
    id:"formatting", name:"Content Formatting AI", icon:FiType, source:"Party content", owner:"Catalog",
    operations:["Format description","Format invitation"], knowledge:"Formatting guidelines and layout examples.",
    controls:"Choose an OpenAI JSON model in Models.", review:"Review formatting before saving."
  },
];

export const providers = { openai: "OpenAI", claude: "Claude", gemini: "Gemini", local: "Local · OpenAI compatible", openrouter: "OpenRouter" };
