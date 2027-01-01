import {
  INTERNSHIP_CATEGORIES,
  type InternshipCategory,
  type RawJobPost,
  type WorkMode,
} from "@/types/internship";
import { stripHtml } from "@/lib/security";

export interface ClassifiedInternship {
  isSriLankaItInternship: boolean;
  reason: string;
  title: string;
  company: string;
  category: InternshipCategory;
  workMode: WorkMode;
  location: string;
  summary: string;
  skills: string[];
  requirements: string[];
  stipend: string | null;
  duration: string | null;
  deadline: string | null;
}

const INTERN_KEYWORDS = [
  /\bintern\b/i,
  /\binternship\b/i,
  /\btrainee\b/i,
  /\bindustrial training\b/i,
  /\bstudent developer\b/i,
  /\bundergraduate\b/i,
];

const SENIOR_EXCLUSIONS = [
  /\bsenior\b/i,
  /\bprincipal\b/i,
  /\bstaff engineer\b/i,
  /\btech lead\b/i,
  /\bengineering manager\b/i,
  /\bdirector\b/i,
  /\barchitect\b/i,
  /\bvp of\b/i,
];

const IT_KEYWORDS = [
  /\bsoftware\b/i,
  /\bdeveloper\b/i,
  /\bengineer\b/i,
  /\bfrontend\b/i,
  /\bfront-end\b/i,
  /\bbackend\b/i,
  /\bback-end\b/i,
  /\bfull[\s-]?stack\b/i,
  /\bqa\b/i,
  /\bquality assurance\b/i,
  /\btest automation\b/i,
  /\bdevops\b/i,
  /\bcloud\b/i,
  /\bdata\b/i,
  /\bmachine learning\b/i,
  /\bai\b/i,
  /\bui\/ux\b/i,
  /\bux\b/i,
  /\bcyber[\s-]?security\b/i,
  /\binfosec\b/i,
  /\bsoc analyst\b/i,
  /\bmobile\b/i,
  /\bflutter\b/i,
  /\bandroid\b/i,
  /\bios\b/i,
  /\bit\b/i,
  /\bsystems?\b/i,
  /\bnetwork\b/i,
  /\bweb\b/i,
  /\breact\b/i,
  /\bnode\.?js\b/i,
  /\bpython\b/i,
  /\bjava\b/i,
];

const SRI_LANKA_KEYWORDS = [
  /\bsri\s*lanka\b/i,
  /\bcolombo\b/i,
  /\bkandy\b/i,
  /\bgalle\b/i,
  /\bmalabe\b/i,
  /\bnawala\b/i,
  /\bjaffna\b/i,
  /\bnegombo\b/i,
  /\bmoratuwa\b/i,
  /\bdehiwala\b/i,
  /\bnugegoda\b/i,
  /\bkurunegala\b/i,
  /\bmatara\b/i,
  /\b\.lk\b/i,
  /\blkr\b/i,
];

const SKILL_DICTIONARY: Array<[RegExp, string]> = [
  [/\btypescript\b/i, "TypeScript"],
  [/\bjavascript\b/i, "JavaScript"],
  [/\breact(\.?js)?\b/i, "React"],
  [/\bnext\.?js\b/i, "Next.js"],
  [/\bvue(\.?js)?\b/i, "Vue.js"],
  [/\bangular\b/i, "Angular"],
  [/\btailwind(\s*css)?\b/i, "Tailwind CSS"],
  [/\bnode\.?js\b/i, "Node.js"],
  [/\bpython\b/i, "Python"],
  [/\bjava\b/i, "Java"],
  [/\bspring(\s*boot)?\b/i, "Spring Boot"],
  [/\bc#|\b\.net\b/i, "C# / .NET"],
  [/\bgolang\b|\bgo\b/i, "Go"],
  [/\bc\+\+/i, "C++"],
  [/\bflutter\b/i, "Flutter"],
  [/\bdart\b/i, "Dart"],
  [/\bkotlin\b/i, "Kotlin"],
  [/\bswift\b/i, "Swift"],
  [/\breact native\b/i, "React Native"],
  [/\bpostgresql\b|\bpostgres\b/i, "PostgreSQL"],
  [/\bmysql\b/i, "MySQL"],
  [/\bmongodb\b/i, "MongoDB"],
  [/\bsql\b/i, "SQL"],
  [/\baws\b/i, "AWS"],
  [/\bazure\b/i, "Azure"],
  [/\bgcp\b|\bgoogle cloud\b/i, "GCP"],
  [/\bdocker\b/i, "Docker"],
  [/\bkubernetes\b|\bk8s\b/i, "Kubernetes"],
  [/\bterraform\b/i, "Terraform"],
  [/\blinux\b/i, "Linux"],
  [/\bgit\b/i, "Git"],
  [/\bplaywright\b/i, "Playwright"],
  [/\bcypress\b/i, "Cypress"],
  [/\bselenium\b/i, "Selenium"],
  [/\bpostman\b/i, "Postman"],
  [/\bfigma\b/i, "Figma"],
  [/\bpytorch\b/i, "PyTorch"],
  [/\btensorflow\b/i, "TensorFlow"],
  [/\bmachine learning\b/i, "Machine Learning"],
  [/\bllm\b|\bgenerative ai\b/i, "LLMs"],
  [/\bowasp\b/i, "OWASP"],
  [/\bsiem\b/i, "SIEM"],
  [/\bfirebase\b/i, "Firebase"],
  [/\bgraphql\b/i, "GraphQL"],
  [/\brest(\s*api)?\b/i, "REST APIs"],
];

export function detectCategory(title: string, description: string): InternshipCategory {
  const combined = `${title} ${description.slice(0, 400)}`;
  if (/\bqa\b|\bquality assurance\b|\btest automation\b|\bsoftware test/i.test(title) || /\bselenium|playwright|cypress/i.test(combined)) {
    return "QA & Automation";
  }
  if (/\bui\/?ux\b|\bproduct design|\bux design|\bui design/i.test(title)) {
    return "UI/UX Design";
  }
  if (/\bcyber|\bsecurity\b|\bsoc\b|\binfosec|\bpenetration/i.test(title)) {
    return "Cybersecurity";
  }
  if (/\bdata\b|\bai\b|\bmachine learning|\bml\b|\banalytics\b/i.test(title)) {
    return "Data & AI";
  }
  if (/\bdevops\b|\bcloud\b|\bsre\b|\binfrastructure/i.test(title)) {
    return "DevOps & Cloud";
  }
  if (/\bmobile\b|\bflutter\b|\bandroid\b|\bios\b|\breact native/i.test(title)) {
    return "Mobile Development";
  }
  if (/\bfull[\s-]?stack\b/i.test(title)) {
    return "Full Stack";
  }
  if (/\bfront[\s-]?end\b|\breact\b|\bnext\.?js\b|\bangular\b/i.test(title)) {
    return "Frontend";
  }
  if (/\bback[\s-]?end\b|\bapi\b|\bjava\b|\b\.net\b|\bnode/i.test(title)) {
    return "Backend";
  }
  if (/\bit support\b|\bhelpdesk\b|\bsystem admin|\bnetwork/i.test(title)) {
    return "IT Support & Systems";
  }
  return "Software Engineering";
}

export function detectWorkMode(location: string, description: string): WorkMode {
  const combined = `${location} ${description.slice(0, 500)}`;
  if (/\bhybrid\b/i.test(combined)) return "Hybrid";
  if (/\bremote\b|\bwork from home\b|\bwfh\b/i.test(combined)) return "Remote";
  return "Onsite";
}

export function extractSkills(text: string): string[] {
  const found: string[] = [];
  for (const [regex, label] of SKILL_DICTIONARY) {
    if (regex.test(text) && !found.includes(label)) {
      found.push(label);
    }
    if (found.length >= 8) break;
  }
  return found;
}

export function normalizeCategory(raw: string | undefined, fallbackTitle: string, fallbackDesc: string): InternshipCategory {
  if (raw) {
    const exact = INTERNSHIP_CATEGORIES.find(
      (c) => c.toLowerCase() === raw.trim().toLowerCase()
    );
    if (exact) return exact;
  }
  return detectCategory(fallbackTitle, fallbackDesc);
}

/**
 * Rule-based deterministic classifier & extractor used both directly and as a
 * reliable fallback when GEMINI_API_KEY is not configured or rate-limited.
 */
export function classifyWithRules(post: RawJobPost): ClassifiedInternship {
  const cleanTitle = stripHtml(post.title, 120);
  const cleanCompany = stripHtml(post.company, 100);
  const cleanDesc = stripHtml(post.description || "", 3000);
  const cleanLoc = stripHtml(post.location || "Colombo, Sri Lanka", 80);
  const combined = `${cleanTitle} ${cleanCompany} ${cleanLoc} ${cleanDesc}`;

  const hasInternSignal =
    INTERN_KEYWORDS.some((r) => r.test(cleanTitle)) ||
    (/\binternship\b/i.test(cleanDesc) && !SENIOR_EXCLUSIONS.some((r) => r.test(cleanTitle)));

  const isSeniorRole = SENIOR_EXCLUSIONS.some((r) => r.test(cleanTitle));
  const hasItSignal = IT_KEYWORDS.some((r) => r.test(`${cleanTitle} ${cleanDesc.slice(0, 600)}`));
  const hasSriLankaSignal =
    SRI_LANKA_KEYWORDS.some((r) => r.test(combined)) ||
    post.applyUrl.toLowerCase().includes(".lk");

  const isSriLankaItInternship =
    hasInternSignal && !isSeniorRole && hasItSignal && hasSriLankaSignal;

  let reason = "Matched Sri Lanka IT internship criteria.";
  if (!hasInternSignal) reason = "Not an internship or trainee role.";
  else if (isSeniorRole) reason = "Senior/lead role excluded.";
  else if (!hasItSignal) reason = "Not an IT/tech domain role.";
  else if (!hasSriLankaSignal) reason = "No Sri Lanka location signal found.";

  const skills = extractSkills(`${cleanTitle} ${cleanDesc}`);
  const summary =
    cleanDesc.length >= 25
      ? cleanDesc.slice(0, 280) + (cleanDesc.length > 280 ? "..." : "")
      : `${cleanTitle} internship opportunity at ${cleanCompany} in ${cleanLoc}. Apply directly on the official posting.`;

  const stipendMatch = cleanDesc.match(/(LKR|Rs\.?)\s?[\d,]+(\s?[-–to]+\s?[\d,]+)?(\s?\/?\s?(month|mo))?/i);
  const durationMatch = cleanDesc.match(/(\d+\s?[-–to]*\s?\d*\s?(months?|weeks?))/i);
  const deadlineMatch = cleanDesc.match(/\b(20\d{2}-\d{2}-\d{2})\b/);

  return {
    isSriLankaItInternship,
    reason,
    title: cleanTitle,
    company: cleanCompany,
    category: detectCategory(cleanTitle, cleanDesc),
    workMode: detectWorkMode(cleanLoc, cleanDesc),
    location: cleanLoc || "Sri Lanka",
    summary,
    skills: skills.length > 0 ? skills : ["Software Development", "Git"],
    requirements: [
      "Undergraduate or recent graduate in IT, Computer Science, or related field",
      "Strong problem-solving skills and willingness to learn in a team",
    ],
    stipend: post.stipend ?? (stipendMatch ? stipendMatch[0] : null),
    duration: post.duration ?? (durationMatch ? durationMatch[1] : "6 Months"),
    deadline: post.deadline ?? (deadlineMatch ? deadlineMatch[1] : null),
  };
}
