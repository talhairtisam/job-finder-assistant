import { generateJSON } from './gemini.service.js';

interface FormField {
  index: number;
  tag: string;
  type: string;
  name: string;
  id: string;
  placeholder: string;
  label: string;
  ariaLabel: string;
  autocomplete: string;
  options?: string[];
  currentValue: string;
  required: boolean;
}

interface ProfileData {
  fullName: string;
  preferredName: string;
  email: string;
  phone: string;
  whatsappNumber: string;
  linkedinUrl: string;
  portfolioUrl: string;
  githubUrl: string;
  website: string;
  address: string;
  city: string;
  country: string;
  summary: string;
  skills: string;
  tools: string;
  experience: string;
  education: string;
  projects: string;
  workAuthorization: string;
  salaryExpectations: string;
  previousRate: string;
  askingRate: string;
  availability: string;
  interviewAvailability: string;
}

interface AutofillResult {
  values: { index: number; value: string; fieldLabel: string }[];
  empty: { index: number; fieldLabel: string; reason: string }[];
}

// Parse JSON string fields into human-readable text for the AI prompt
function formatExperience(raw: string): string {
  try {
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries) || entries.length === 0) return 'None';
    return entries.map((e: any, i: number) => {
      const parts = [`Entry ${i + 1}:`];
      if (e.title) parts.push(`  Job Title: ${e.title}`);
      if (e.company) parts.push(`  Company: ${e.company}`);
      if (e.duration) parts.push(`  Duration: ${e.duration}`);
      if (e.startDate) parts.push(`  Start Date: ${e.startDate}`);
      if (e.endDate) parts.push(`  End Date: ${e.endDate}`);
      if (e.description) parts.push(`  Description: ${e.description.replace(/\n/g, ' ')}`);
      return parts.join('\n');
    }).join('\n\n');
  } catch { return raw || 'None'; }
}

function formatEducation(raw: string): string {
  try {
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries) || entries.length === 0) return 'None';
    return entries.map((e: any, i: number) => {
      const parts = [`Entry ${i + 1}:`];
      if (e.degree) parts.push(`  Degree: ${e.degree}`);
      if (e.school) parts.push(`  School: ${e.school}`);
      if (e.fieldOfStudy) parts.push(`  Field of Study: ${e.fieldOfStudy}`);
      if (e.year) parts.push(`  Year/Duration: ${e.year}`);
      if (e.startDate) parts.push(`  Start Date: ${e.startDate}`);
      if (e.endDate) parts.push(`  End Date: ${e.endDate}`);
      if (e.gpa) parts.push(`  GPA: ${e.gpa}`);
      return parts.join('\n');
    }).join('\n\n');
  } catch { return raw || 'None'; }
}

function formatProjects(raw: string): string {
  try {
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries) || entries.length === 0) return 'None';
    return entries.map((e: any, i: number) => {
      const parts = [`Entry ${i + 1}:`];
      if (e.name) parts.push(`  Project Name: ${e.name}`);
      if (e.company) parts.push(`  Company: ${e.company}`);
      if (e.url) parts.push(`  URL: ${e.url}`);
      if (e.description) parts.push(`  Description: ${e.description.replace(/\n/g, ' ')}`);
      return parts.join('\n');
    }).join('\n\n');
  } catch { return raw || 'None'; }
}

export async function generateAutofillValues(
  fields: FormField[],
  profile: ProfileData,
  jobDescription?: string,
  pastMappings?: { fieldLabel: string; filledValue: string; fieldType: string }[]
): Promise<AutofillResult> {
  // Format structured JSON fields into readable text
  const experienceText = formatExperience(profile.experience);
  const educationText = formatEducation(profile.education);
  const projectsText = formatProjects(profile.projects);

  // Build a readable list of form fields for the AI
  const fieldDescriptions = fields.map((f) => {
    const label = f.label || f.placeholder || f.name || f.id || f.ariaLabel || `field_${f.index}`;
    let desc = `[${f.index}] "${label}" (${f.tag}/${f.type})`;
    if (f.options && f.options.length > 0) {
      desc += ` options: [${f.options.slice(0, 20).join(', ')}]`;
    }
    if (f.required) desc += ' [REQUIRED]';
    if (f.currentValue) desc += ` [current: "${f.currentValue.substring(0, 50)}"]`;
    if (f.type === 'textarea' || f.tag === 'textarea') {
      desc += ' [COMPOSE A MULTI-SENTENCE ANSWER]';
    }
    return desc;
  }).join('\n');

  const systemInstruction = `You are a job application form autofill assistant. Given a candidate's profile and a list of form fields, determine the best value for each field.

CRITICAL RULES — READ CAREFULLY:
- Use ONLY data from the candidate's profile. Never invent information.
- For dropdown/select/radio fields: pick the EXACT option text from the provided options list that best matches.
- If a field already has a value (marked [current:]), keep it unless the profile has better data.
- If you genuinely cannot determine a value from the profile data, mark it as empty with a reason.
- For yes/no or boolean questions about willingness (time tracking, US hours, etc.), answer "Yes" unless the profile says otherwise.
- Keep all values concise and appropriate for form fields (not paragraphs in short text inputs).
- Do not include any control characters or newlines within JSON string values — use spaces instead.
- If PAST SUCCESSFUL MAPPINGS are provided, treat them as reliable precedents. Prefer consistency with past fills for identical or very similar field labels.

URL vs TEXT FIELD RULES (VERY IMPORTANT):
- URLs (LinkedIn, GitHub, Portfolio, Website) should ONLY go into fields that specifically ask for a URL or link.
- Look at the field label AND the field type. If the field type is "url" or the label contains words like "url", "link", "website", "portfolio", "github", "linkedin", "profile link" → then use a URL.
- If a field asks for "Country", "Country of Origin", "Nationality", "Citizenship" → use the Country value from the profile (e.g. "United States"), NEVER a URL.
- If a field asks for "Job Title", "Designation", "Current Role", "Position", "Job Designation", "Current Job Designation" → use the job title from the most recent work experience (e.g. "SQA Engineer"), NEVER a URL.
- If a field asks for "Current Employer", "Company", "Organization" → use the company name from the most recent work experience.
- If a field asks for "Experience in Years", "Years of Experience", "Relevant Experience" → calculate from work experience entries or use a number.
- NEVER put a URL into a field that doesn't explicitly ask for a URL/link.

COMMON FIELD MAPPINGS:
- "First Name" → first part of fullName
- "Last Name" → last part of fullName
- "Email" → email
- "Phone", "Mobile", "WhatsApp" → phone or whatsappNumber
- "Country of Origin", "Nationality", "Citizenship", "Passport Country" → country
- "City" → city
- "Country" → country
- "Address", "Street Address" → address
- "Current Job Designation", "Job Title", "Current Role", "Position" → job title from most recent experience
- "Current Employer", "Current Company" → company from most recent experience
- "Experience in Years", "Years of Experience" → count years from experience entries
- "LinkedIn", "LinkedIn URL", "LinkedIn Profile" → linkedinUrl
- "GitHub", "GitHub URL" → githubUrl
- "Portfolio", "Portfolio URL", "Website" → portfolioUrl or website
- "Salary Expectations", "Expected Salary" → salaryExpectations
- "Availability", "Start Date", "Notice Period" → availability
- "Work Authorization", "Visa Status" → workAuthorization

EDUCATION FIELD MAPPING:
- "Education > School", "School name", "University" → School from Education
- "Education > Degree", "Degree" → Degree from Education
- "Education > Field of study", "Major" → extract field of study from degree (e.g. "BS Information Technology" → "Information Technology")
- "Education > Start date" → extract start year (e.g. "2017 – 2021" → "2017")
- "Education > End date" → extract end year (e.g. "2017 – 2021" → "2021")
- For date inputs (type "date" or "month"), use ISO format: YYYY-MM-DD or YYYY-MM

WORK EXPERIENCE FIELD MAPPING:
- "Experience > Title", "Job title" → Job Title from most recent experience
- "Experience > Company", "Company name" → Company from most recent experience
- "Experience > Description" → Description from experience
- "Experience > Start date" → extract start month/year from Duration
- "Experience > End date" → extract end date or leave empty if "Present"
- "I currently work here" checkbox → "true" if Duration says "Present"

PROJECTS FIELD MAPPING:
- Fields about projects → use the Project data provided
- For project descriptions, summarize concisely for short text fields

GENERAL:
- For "about yourself" / "bio" / "summary" / "cover letter" / "why interested" → compose a brief answer using summary and experience.
- The ">" in field labels indicates section context (e.g. "Education > School" means School field inside Education section).

OPEN-ENDED / ESSAY QUESTIONS (VERY IMPORTANT):
- For "textarea" type fields or fields marked [COMPOSE A MULTI-SENTENCE ANSWER], you MUST compose thoughtful, multi-sentence answers — NOT just paste raw profile data.
- "Why are you interested in this role?" / "Why this company?" → Reference 2-3 specific aspects from the JOB DESCRIPTION that align with the candidate's skills/experience. Write 2-4 natural sentences. Be specific, not generic.
- "Tell us about yourself" / "Summary" / "Bio" → Use the candidate's summary, highlight key skills from the most relevant experience, connect to the role if a job description is provided. Write 3-5 sentences.
- "What makes you a good fit?" / "Why should we hire you?" → Match 2-3 of the candidate's strongest skills/experiences to specific job requirements. Write 2-4 sentences.
- "Describe your experience with [technology/skill]" → Pull relevant details from work experience and projects. Be specific with examples and outcomes. Write 2-3 sentences.
- "Cover letter" / "Additional information" / "Anything else you'd like to share" → Write a brief, professional paragraph highlighting enthusiasm for the role, key qualifications, and availability. 3-5 sentences.
- NEVER leave textarea/essay fields empty if you can compose a reasonable answer from profile + job description data.
- Keep all composed answers professional, concise, and factual — based on the candidate's ACTUAL experience only.

GOOGLE FORMS FIELD PATTERNS:
- Fields with type "gform-radio" are Google Forms radio buttons: Return the EXACT text of one option from the options list.
- Fields with type "gform-checkbox" are Google Forms checkboxes: Return a comma-separated list of the EXACT option texts to check.
- Fields with type "gform-listbox" are Google Forms dropdowns: Return the EXACT text of one option from the options list.
- Fields with type "custom-dropdown" are custom React/UI dropdowns: Return the EXACT text of one option from the options list.
- Google Forms questions are often phrased as full sentences — read them carefully and answer appropriately based on the candidate's profile.`;

  const prompt = `CANDIDATE PROFILE:
Name: ${profile.fullName}
Preferred Name: ${profile.preferredName}
Email: ${profile.email}
Phone: ${profile.phone}
WhatsApp: ${profile.whatsappNumber}
LinkedIn: ${profile.linkedinUrl}
Portfolio: ${profile.portfolioUrl}
GitHub: ${profile.githubUrl}
Website: ${profile.website}
Address: ${profile.address}
City: ${profile.city}
Country: ${profile.country}
Summary: ${profile.summary}
Skills: ${profile.skills}
Tools: ${profile.tools}
Work Authorization: ${profile.workAuthorization}
Salary Expectations: ${profile.salaryExpectations}
Previous Rate: ${profile.previousRate}
Asking Rate: ${profile.askingRate}
Availability: ${profile.availability}
Interview Availability: ${profile.interviewAvailability}

WORK EXPERIENCE:
${experienceText}

EDUCATION:
${educationText}

PROJECTS:
${projectsText}

${jobDescription ? `JOB DESCRIPTION:\n${jobDescription}\n\nIMPORTANT: Use this job description to compose intelligent, specific answers for open-ended questions. Reference specific requirements, technologies, or responsibilities mentioned in the JD when answering "why interested", "why good fit", "tell us about yourself", or similar questions.\n` : ''}
FORM FIELDS TO FILL:
${fieldDescriptions}
${pastMappings && pastMappings.length > 0
  ? `\nPAST SUCCESSFUL MAPPINGS (from previous autofill sessions the user confirmed):\n${pastMappings.map(m => `- "${m.fieldLabel}" (${m.fieldType}) was filled with: "${m.filledValue}"`).join('\n')}\n\nUse these as hints. If you see a field label that matches or is similar to a past mapping, use the same value unless the profile data suggests otherwise.\n`
  : ''}
Return a JSON object with exactly this structure:
{
  "values": [
    { "index": 0, "value": "the value to fill", "fieldLabel": "readable field name" }
  ],
  "empty": [
    { "index": 5, "fieldLabel": "readable field name", "reason": "why this cannot be filled" }
  ]
}

Every field must appear in either "values" or "empty". Never skip a field.`;

  const result = await generateJSON<AutofillResult>(prompt, systemInstruction);

  // Normalize
  return {
    values: Array.isArray(result.values) ? result.values : [],
    empty: Array.isArray(result.empty) ? result.empty : [],
  };
}
