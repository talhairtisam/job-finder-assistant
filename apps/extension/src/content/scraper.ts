/// <reference types="chrome" />

interface ScrapedJob {
  title: string;
  company: string;
  location: string;
  description: string;
  skills: string[];
  url: string;
  platform: string;
}

(async function () {
  const url = window.location.href;
  const hostname = window.location.hostname;

  // Wait for page to be ready
  await waitForContent();

  let data: ScrapedJob;

  if (hostname.includes('linkedin.com')) {
    data = await scrapeLinkedInWithRetry();
  } else if ((hostname.includes('google.com') || hostname.includes('google.co')) && url.includes('/forms/')) {
    data = scrapeGoogleForms();
  } else if (hostname.includes('google.com') || hostname.includes('google.co')) {
    data = scrapeGoogleJobs();
  } else if (hostname.includes('ashbyhq.com') || hostname.includes('jobs.ashby.com')) {
    data = scrapeAshby();
  } else if (hostname.includes('smartrecruiters.com')) {
    data = scrapeSmartRecruiters();
  } else if (hostname.includes('greenhouse.io')) {
    data = scrapeGreenhouse();
  } else if (hostname.includes('lever.co')) {
    data = scrapeLever();
  } else if (hostname.includes('indeed.com')) {
    data = scrapeIndeed();
  } else if (hostname.includes('glassdoor.com')) {
    data = scrapeGlassdoor();
  } else if (hostname.includes('workday.com')) {
    data = scrapeWorkday();
  } else {
    data = scrapeGeneric();
  }

  data.url = url;
  data.platform = hostname;

  // Clean up all fields
  data.title = cleanText(data.title);
  data.company = cleanText(data.company);
  data.location = cleanText(data.location);

  // Extract skills from description if not already set
  if (!data.skills || data.skills.length === 0) {
    data.skills = extractSkillsFromDescription(data.description);
  }

  chrome.runtime.sendMessage({ type: 'JOB_SCRAPED', data });
})();

// ─── Utility Functions ───

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function waitForContent(): Promise<void> {
  return new Promise((resolve) => {
    if (document.readyState === 'complete') {
      setTimeout(resolve, 300);
    } else {
      window.addEventListener('load', () => setTimeout(resolve, 300));
    }
  });
}

function cleanText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

// ─── Skills Extraction ───

function extractSkillsFromDescription(description: string): string[] {
  if (!description || description.length < 50) return [];

  const lines = description.split('\n').map((l) => l.trim());
  const skills: Set<string> = new Set();

  // Known tech skills / tools to match in text
  const knownSkills = [
    // Programming Languages
    'JavaScript', 'TypeScript', 'Python', 'Java', 'C#', 'C\\+\\+', 'Go', 'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'Scala', 'R',
    'Perl', 'Dart', 'Elixir', 'Haskell', 'Lua', 'MATLAB', 'Objective-C', 'Shell', 'Bash', 'PowerShell', 'SQL', 'PL/SQL', 'T-SQL',
    // Frontend
    'React', 'Angular', 'Vue\\.?js', 'Svelte', 'Next\\.?js', 'Nuxt\\.?js', 'HTML', 'CSS', 'SASS', 'SCSS', 'Less',
    'Tailwind', 'Bootstrap', 'Material UI', 'Chakra UI', 'jQuery', 'Redux', 'Zustand', 'MobX', 'Webpack', 'Vite', 'Rollup',
    'Storybook', 'Figma',
    // Backend
    'Node\\.?js', 'Express', 'FastAPI', 'Django', 'Flask', 'Spring Boot', 'Spring', 'ASP\\.NET', '\\.NET', 'Rails',
    'Laravel', 'NestJS', 'Koa', 'Hapi', 'GraphQL', 'REST', 'gRPC', 'WebSocket',
    // Databases
    'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Elasticsearch', 'DynamoDB', 'Cassandra', 'SQLite', 'Oracle',
    'SQL Server', 'MariaDB', 'CouchDB', 'Neo4j', 'Firebase', 'Supabase', 'Prisma', 'Sequelize', 'Mongoose',
    // Cloud & DevOps
    'AWS', 'Azure', 'GCP', 'Google Cloud', 'Docker', 'Kubernetes', 'Terraform', 'Ansible', 'Jenkins', 'GitLab CI',
    'GitHub Actions', 'CircleCI', 'Travis CI', 'Nginx', 'Apache', 'Linux', 'Heroku', 'Vercel', 'Netlify',
    'CloudFormation', 'Lambda', 'EC2', 'S3', 'ECS', 'EKS', 'Fargate',
    // Testing
    'Jest', 'Mocha', 'Cypress', 'Selenium', 'Playwright', 'Puppeteer', 'JUnit', 'TestNG', 'PyTest',
    'RSpec', 'Enzyme', 'Testing Library', 'Vitest', 'Appium', 'Robot Framework', 'Postman', 'SoapUI',
    'Cucumber', 'BDD', 'TDD', 'E2E',
    // Data & ML
    'Pandas', 'NumPy', 'TensorFlow', 'PyTorch', 'Scikit-learn', 'Keras', 'Spark', 'Hadoop', 'Kafka',
    'Airflow', 'dbt', 'Snowflake', 'BigQuery', 'Redshift', 'Tableau', 'Power BI', 'Looker',
    // Mobile
    'React Native', 'Flutter', 'SwiftUI', 'Jetpack Compose', 'Xamarin', 'Ionic',
    // Tools & Practices
    'Git', 'GitHub', 'GitLab', 'Bitbucket', 'Jira', 'Confluence', 'Slack', 'Agile', 'Scrum', 'Kanban',
    'CI/CD', 'DevOps', 'Microservices', 'Serverless', 'OAuth', 'JWT', 'SAML', 'SSO',
    'API', 'SDK', 'SaaS', 'PaaS', 'IaaS',
    // QA specific
    'Manual Testing', 'Automation Testing', 'Test Automation', 'QA', 'Quality Assurance',
    'Load Testing', 'Performance Testing', 'Security Testing', 'Regression Testing',
    'API Testing', 'Mobile Testing', 'Cross-browser', 'Accessibility Testing',
    'TestRail', 'Zephyr', 'qTest', 'Bugzilla', 'Charles Proxy', 'Fiddler',
    'JMeter', 'Gatling', 'k6', 'Locust', 'Artillery',
    'Allure', 'ExtentReports', 'Mochawesome',
    'XPath', 'CSS Selectors', 'Page Object Model', 'POM',
    'ISTQB', 'CTFL',
  ];

  // Build regex pattern — match whole words, case-insensitive
  const fullText = description;
  for (const skill of knownSkills) {
    const regex = new RegExp(`\\b${skill}\\b`, 'i');
    const match = fullText.match(regex);
    if (match) {
      // Use the exact casing from the knownSkills list for consistency
      const cleanSkill = skill.replace(/\\\./g, '.').replace(/\\\+/g, '+');
      skills.add(cleanSkill);
    }
  }

  // Also extract skills from bullet point sections
  const skillSectionPattern = /\b(skills|requirements|qualifications|tech stack|technologies|tools|must.have|nice.to.have|what you.ll need|what we.re looking for|ideal profile|required|preferred)\b/i;
  let inSkillSection = false;

  for (const line of lines) {
    if (skillSectionPattern.test(line) && line.length < 100) {
      inSkillSection = true;
      continue;
    }

    // Stop skill section at next heading-like line
    if (inSkillSection && line.length < 80 && /^[A-Z]/.test(line) && !line.startsWith('•') && !line.startsWith('-') && !line.startsWith('*') && line.split(' ').length <= 5) {
      inSkillSection = false;
    }

    if (inSkillSection && (line.startsWith('•') || line.startsWith('-') || line.startsWith('*') || line.startsWith('–'))) {
      // Extract tech terms from bullet points — shorter bullets are likely individual skills
      const bulletText = line.replace(/^[•\-*–]\s*/, '').trim();
      if (bulletText.length < 60 && bulletText.length > 1) {
        // This might be a skill like "Python" or "3+ years of React"
        // Extract the core skill name
        const coreMatch = bulletText.match(/(?:experience (?:with|in)|proficiency (?:with|in)|knowledge of|familiarity with|expertise in)?\s*(.+)/i);
        if (coreMatch) {
          const candidate = coreMatch[1].replace(/\d+\+?\s*years?\s*(of\s*)?/i, '').trim();
          if (candidate.length >= 2 && candidate.length < 50) {
            skills.add(candidate);
          }
        }
      }
    }
  }

  return Array.from(skills);
}

// Convert an element's HTML into properly formatted plain text
function htmlToFormattedText(el: Element): string {
  const clone = el.cloneNode(true) as Element;

  // Remove script/style tags
  clone.querySelectorAll('script, style, svg, img, button, input').forEach((e) => e.remove());

  let html = clone.innerHTML;

  // Convert block elements to line breaks BEFORE stripping tags
  // Headers get double newline
  html = html.replace(/<\/(h[1-6])>/gi, '\n\n');
  html = html.replace(/<h[1-6][^>]*>/gi, '\n');

  // Paragraphs and divs get line breaks
  html = html.replace(/<\/(p|div|section|article)>/gi, '\n');
  html = html.replace(/<(p|div|section|article)[^>]*>/gi, '\n');

  // Line breaks
  html = html.replace(/<br\s*\/?>/gi, '\n');
  html = html.replace(/<hr\s*\/?>/gi, '\n---\n');

  // List items get bullet points
  html = html.replace(/<li[^>]*>/gi, '\n• ');
  html = html.replace(/<\/li>/gi, '');
  html = html.replace(/<\/?[ou]l[^>]*>/gi, '\n');

  // Table cells get tab separation
  html = html.replace(/<\/td>/gi, '\t');
  html = html.replace(/<\/tr>/gi, '\n');
  html = html.replace(/<\/?table[^>]*>/gi, '\n');

  // Strong/bold
  html = html.replace(/<\/?(?:strong|b)[^>]*>/gi, '');

  // Strip remaining HTML tags
  html = html.replace(/<[^>]+>/g, '');

  // Decode HTML entities
  html = html.replace(/&amp;/g, '&');
  html = html.replace(/&lt;/g, '<');
  html = html.replace(/&gt;/g, '>');
  html = html.replace(/&quot;/g, '"');
  html = html.replace(/&#39;/g, "'");
  html = html.replace(/&nbsp;/g, ' ');
  html = html.replace(/&#x27;/g, "'");
  html = html.replace(/&#x2F;/g, '/');

  // Clean up whitespace while preserving intentional line breaks
  const lines = html.split('\n').map((line) => line.replace(/\s+/g, ' ').trim());

  // Remove excessive blank lines (max 2 consecutive)
  const result: string[] = [];
  let blankCount = 0;
  for (const line of lines) {
    if (line === '') {
      blankCount++;
      if (blankCount <= 2) result.push('');
    } else {
      blankCount = 0;
      result.push(line);
    }
  }

  return result.join('\n').trim();
}

function getText(selector: string): string {
  const el = document.querySelector(selector);
  return el?.textContent?.trim() || '';
}

function getFormattedText(selector: string): string {
  const el = document.querySelector(selector);
  if (!el) return '';
  return htmlToFormattedText(el);
}

function getTextByContains(tag: string, hrefPart: string): string {
  const els = document.querySelectorAll(`${tag}[href*="${hrefPart}"]`);
  for (const el of els) {
    const text = el.textContent?.trim();
    if (text && text.length > 1 && text.length < 100) return text;
  }
  return '';
}

// Find the best description element from a list of selectors
function findDescription(selectors: string[]): string {
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el && el.textContent && el.textContent.trim().length > 80) {
      return htmlToFormattedText(el);
    }
  }
  return '';
}

// ─── LinkedIn ───

async function scrapeLinkedInWithRetry(): Promise<ScrapedJob> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const data = scrapeLinkedIn();
    if (data.title && data.description) return data;
    await sleep(500);
  }
  return scrapeLinkedIn();
}

function scrapeLinkedIn(): ScrapedJob {
  let title = '';
  let company = '';
  let location = '';
  let description = '';

  // ── Step 1: Find the job detail pane (RIGHT SIDE ONLY) ──
  let detailPane: HTMLElement | null = null;
  let matchedSelector = '';

  // LinkedIn split-view: job list on left, details on right
  // Try multiple selector strategies with enhanced selectors from smart app
  const paneSelectors = [
    '.jobs-search__job-details',
    '.job-details-jobs-unified-top-card',
    '.jobs-unified-top-card',
    '.scaffold-layout__detail',
    '.job-view-layout',
    '.jobs-details',
    'div[class*="job-details"]',
    'div[class*="jobs-details"]',
    'div[class*="scaffold-layout__detail"]',
    'main div[class*="details"]',
  ];

  // Strategy A: Find by selector + position check
  for (const sel of paneSelectors) {
    const el = document.querySelector(sel) as HTMLElement;
    if (el && el.innerText && el.innerText.trim().length > 100) {
      const rect = el.getBoundingClientRect();
      const isRightSide = rect.left > 150; // Right panel is further from left edge
      const isLargeEnough = rect.width > 250;
      if (isRightSide && isLargeEnough) {
        detailPane = el;
        matchedSelector = sel + ' (positioned right)';
        break;
      }
    }
  }

  // Strategy B: Find by class name containing "detail" and being large enough
  if (!detailPane) {
    const allDivs = document.querySelectorAll('div');
    for (const div of allDivs) {
      const className = div.className || '';
      if (typeof className === 'string' &&
          (className.includes('detail') || className.includes('job-view')) &&
          div.textContent && div.textContent.length > 500) {
        const rect = div.getBoundingClientRect();
        if (rect.width > 300 && rect.height > 300) {
          detailPane = div as HTMLElement;
          matchedSelector = 'class contains detail (fallback)';
          break;
        }
      }
    }
  }

  if (!detailPane) {
    const descContainer = document.querySelector('#job-details');
    if (descContainer) {
      let el = descContainer.parentElement as HTMLElement | null;
      while (el && el !== document.body && el !== document.documentElement) {
        const style = window.getComputedStyle(el);
        if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
          detailPane = el;
          break;
        }
        el = el.parentElement as HTMLElement | null;
      }
    }
  }

  // Strategy C: Find a scrollable pane that contains "About the job"
  if (!detailPane) {
    const allElements = document.querySelectorAll('div, section, main, article');
    for (const el of allElements) {
      const htmlEl = el as HTMLElement;
      const style = window.getComputedStyle(htmlEl);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          htmlEl.innerText && htmlEl.innerText.length > 500 &&
          /about the job/i.test(htmlEl.innerText)) {
        const rect = htmlEl.getBoundingClientRect();
        if (rect.width > 300 && rect.height > 200) {
          detailPane = htmlEl;
          break;
        }
      }
    }
  }

  // Strategy D: Find the smallest container that has "About the job" and an h1
  if (!detailPane) {
    let bestPane: HTMLElement | null = null;
    let bestLen = Infinity;
    const allElements = document.querySelectorAll('div, section, main, article');
    for (const el of allElements) {
      const htmlEl = el as HTMLElement;
      const text = htmlEl.innerText || '';
      if (text.length > 300 && text.length < bestLen &&
          /about the job/i.test(text) &&
          htmlEl.querySelector('h1')) {
        const rect = htmlEl.getBoundingClientRect();
        if (rect.width > 250 && rect.height > 200) {
          bestPane = htmlEl;
          bestLen = text.length;
        }
      }
    }
    if (bestPane) detailPane = bestPane;
  }

  // ── Step 2: Get title from h1 ONLY within the detail pane (not from document) ──
  if (detailPane) {
    const h1El = detailPane.querySelector('h1');
    if (h1El) {
      const h1Text = h1El.textContent?.trim() || '';
      // Validate: a real job title should be 3+ chars, not a number/notification
      if (h1Text.length >= 3 && !/^\d+\s*(notification|message|update)/i.test(h1Text)) {
        title = h1Text;
      }
    }
  }

  // ── Step 3: Text-based extraction from the detail pane ──
  const paneText = detailPane?.innerText || document.body.innerText || '';
  const allLines: string[] = paneText.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);

  // Find description heading — "About the job", "THE ROLE", "Job Description", etc.
  const descHeadingPattern = /^(about the job|the role|job description|description|overview|what you'll do|responsibilities)$/i;
  const aboutIdx = allLines.findIndex((l: string) => descHeadingPattern.test(l));

  // ── Step 3a: Description ──
  const jobDetailsEl = document.querySelector('#job-details');
  if (jobDetailsEl) {
    description = htmlToFormattedText(jobDetailsEl);
  }

  if (!description && aboutIdx >= 0) {
    const descLines: string[] = [];
    const stopPatterns = /^(similar jobs|people also viewed|more jobs|show more jobs|you might also like|explore more|recommended for you|activity on this job|interested in working|company photos|i'm interested|learn more$)/i;
    for (let i = aboutIdx + 1; i < allLines.length; i++) {
      if (stopPatterns.test(allLines[i])) break;
      descLines.push(allLines[i]);
    }
    description = descLines.join('\n');
  }

  if (!description) {
    description = scrapeLinkedInDescription();
  }

  // ── Step 3b: Metadata from lines above description heading ──
  const metaLines: string[] = aboutIdx > 0 ? allLines.slice(0, aboutIdx) : allLines.slice(0, 25);

  // ── Location ── Enhanced with smart app's tertiary container approach
  // First try the tertiary container approach (works best on current LinkedIn)
  if (!location && detailPane) {
    const tertiaryContainer = detailPane.querySelector('.job-details-jobs-unified-top-card__tertiary-description-container');
    if (tertiaryContainer) {
      const locationSpans = tertiaryContainer.querySelectorAll('.tvm__text--low-emphasis, .t-14.t-black--light.t-normal');
      if (locationSpans.length > 0) {
        const firstSpan = locationSpans[0] as HTMLElement;
        const locationText = firstSpan.textContent?.trim() || '';

        // Validate it looks like a location (not time/applicant info)
        if (locationText &&
            !locationText.includes('ago') &&
            !locationText.includes('people') &&
            !locationText.includes('clicked') &&
            !locationText.includes('employees') &&
            !locationText.includes('followers') &&
            locationText.length < 50) {
          location = locationText;
        }
      }
    }
  }

  // Try additional location selectors if still not found
  if (!location && detailPane) {
    const locationSelectors = [
      '.jobs-unified-top-card__bullet',
      '.job-details-jobs-unified-top-card__bullet',
      '.jobs-details-top-card__bullet',
      '.jobs-unified-top-card__job-location',
      '[data-test-id="job-location"]',
      '.tvm__text.tvm__text--low-emphasis',
    ];

    for (const sel of locationSelectors) {
      const el = detailPane.querySelector(sel) as HTMLElement;
      if (el && el.textContent) {
        const t = el.textContent.trim();
        if (!t.includes('employees') &&
            !t.includes('followers') &&
            !t.includes('ago') &&
            !t.includes('people') &&
            !t.includes('clicked') &&
            t.length > 0) {
          location = t;
          break;
        }
      }
    }
  }

  // Fallback to text-based extraction from meta lines
  if (!location) {
    for (const line of metaLines) {
      if (!/·/.test(line)) continue;
      const parts = line.split('·').map((p: string) => p.trim());

      const agoPart = parts.find((p: string) => /\d+\s*(hour|day|week|minute|month|second)s?\s*ago/i.test(p));
      if (agoPart) {
        const locParts = parts.filter((p: string) => p !== agoPart);
        const locPart = locParts.find((p: string) =>
          /remote|hybrid|on.?site/i.test(p) ||
          /\b(united states|usa|uk|canada|india|pakistan|germany|australia|remote|state|city)\b/i.test(p) ||
          /\(.*\)/.test(p)
        ) || locParts[locParts.length - 1] || '';
        if (locPart && !location) location = locPart;
        break;
      }

      const locPart = parts.find((p: string) =>
        /remote|hybrid|on.?site/i.test(p) ||
        /\b(united states|usa|uk|canada|india|pakistan|germany|australia)\b/i.test(p) ||
        /\(.*\)/.test(p)
      );
      if (locPart && !location) {
        location = locPart;
        const companyPart = parts.find((p: string) => p !== locPart && p.length >= 2);
        if (companyPart && !company) company = companyPart;
        break;
      }
    }
  }

  // Location fallback: standalone location line (no ·)
  if (!location) {
    const locLine = metaLines.find((l: string) =>
      l !== title && l.length < 80 && (
        /\b(united states|usa|uk|canada|india|pakistan|germany|australia)\b/i.test(l) ||
        /\b(remote|hybrid|on.?site)\b/i.test(l)
      )
    );
    if (locLine) location = locLine;
  }

  // ── Company ── Enhanced extraction
  // First try specific company selectors in detail pane
  if (!company && detailPane) {
    const companySelectors = [
      '.jobs-unified-top-card__company-name',
      '.job-details-jobs-unified-top-card__company-name',
      '.jobs-details-top-card__company-url',
      'a[data-control-name="job_details_topcard_company_url"]',
      '.job-details-jobs-unified-top-card__primary-description',
    ];

    for (const sel of companySelectors) {
      const el = detailPane.querySelector(sel) as HTMLElement;
      if (el && el.textContent && el.textContent.trim().length > 0) {
        company = el.textContent.trim();
        break;
      }
    }
  }

  // ── Company from metadata lines (excluding title) ──
  if (!company) {
    const uiPatterns = /^(easy apply|apply|save|share|show more|follow|contract|full.?time|part.?time|internship|promoted|reactivate|premium|about the job|the role|job description|scrape|your profile|show match|tailor my|help me|beta|is this|did you apply|let us know|yes|no|responses managed|over \d+|people clicked|\$[\d,]+|✓|·|👍|👎|\d+\s*(hour|day|week|minute|notification|message|update|new)|promoted by|how promoted|your profile was|verified|job moved|in progress|job tracker|did you finish|you'll find|be an early|actively hiring|back to jobs?|interested in)/i;

    const candidates = metaLines
      .slice(0, Math.min(metaLines.length, 15))
      .filter((l: string) => l.length >= 2 && l.length < 200 && !uiPatterns.test(l))
      .filter((l: string) => !/^(remote|hybrid|on.?site)$/i.test(l))
      .filter((l: string) => !/·/.test(l))
      .filter((l: string) => l !== title && l !== location); // Exclude already-found title and location

    if (candidates.length >= 1) {
      company = candidates[0];
    }
  }

  // ── Title from candidates if h1 didn't work ──
  if (!title) {
    const uiPatterns = /^(easy apply|apply|save|share|show more|follow|contract|full.?time|part.?time|internship|promoted|reactivate|premium|about the job|the role|job description|scrape|your profile|show match|tailor my|help me|beta|is this|did you apply|let us know|yes|no|responses managed|over \d+|people clicked|\$[\d,]+|✓|·|👍|👎|\d+\s*(hour|day|week|minute)|promoted by|how promoted|your profile was|verified|job moved|in progress|job tracker|did you finish|you'll find|be an early|actively hiring|back to jobs?|interested in)/i;
    const candidates = metaLines
      .slice(0, Math.min(metaLines.length, 10))
      .filter((l: string) => l.length >= 3 && l.length < 200 && !uiPatterns.test(l))
      .filter((l: string) => !/·/.test(l))
      .filter((l: string) => l !== company && l !== location);
    if (candidates.length >= 1) title = candidates[0];
  }

  // ── Step 4: Fallback — parse document.title ──
  if (!title || !company) {
    const docTitle = document.title.replace(/^\(\d+\)\s*/, '');
    const match = docTitle.match(/^(.+?)\s*[-–]\s*(.+?)\s*\|\s*LinkedIn/i);
    if (match) {
      if (!title) title = match[1].trim();
      if (!company) company = match[2].trim();
    }
  }

  console.log('[Scraper] LinkedIn Extraction:');
  console.log('  Matched selector:', matchedSelector || 'NONE');
  console.log('  Title:', title);
  console.log('  Company:', company);
  console.log('  Location:', location);
  console.log('  Description length:', description.length);
  console.log('  Detail pane found:', !!detailPane);
  console.log('  Meta lines count:', metaLines.length);
  console.log('  First 10 meta lines:', metaLines.slice(0, 10));

  return { title, company, location, description, skills: [], url: '', platform: '' };
}

function scrapeLinkedInDescription(): string {
  // Enhanced description selectors from smart app - much more comprehensive
  const desc = findDescription([
    '#job-details',
    '.jobs-box__html-content',
    '.jobs-description-content__text',
    '.jobs-description__content',
    '.job-details-jobs-unified-top-card__job-description',
    '.jobs-unified-top-card__job-description',
    '.jobs-box--fadeable',
    '.jobs-description-content',
    '.jobs-description',
    '.jobs-box--full-width .jobs-box__html-content',
    '.jobs-description--reformatted .jobs-box__html-content',
    '.jobs-description__container .jobs-box__html-content',
    'article.jobs-description__container',
    '.jobs-description-content .jobs-box__html-content',
    '[class*="jobs-description"]',
    '.description__text',
  ]);
  if (desc) return desc;

  // Find "About the job" heading and get its container
  const headings = document.querySelectorAll('h2, h3');
  for (const h of headings) {
    const t = h.textContent?.trim().toLowerCase() || '';
    if (t.includes('about the job') || t.includes('job description')) {
      const section = h.closest('section') || h.closest('[class*="description"]') || h.closest('.jobs-box') || h.closest('.artdeco-card') || h.parentElement;
      if (section && section.textContent!.trim().length > 80) {
        return htmlToFormattedText(section);
      }
    }
  }

  // Try to find description within detail pane containers
  const detailPaneSelectors = [
    '.jobs-search__job-details',
    '.job-details-jobs-unified-top-card',
    '.jobs-unified-top-card',
    '[class*="job-details"]',
  ];

  for (const sel of detailPaneSelectors) {
    const pane = document.querySelector(sel);
    if (pane) {
      const descEl = pane.querySelector('.jobs-box__html-content') || pane.querySelector('[class*="description"]');
      if (descEl && descEl.textContent && descEl.textContent.trim().length > 80) {
        return htmlToFormattedText(descEl);
      }
    }
  }

  // Largest block in the job details pane
  const main = document.querySelector('.jobs-search__job-details') ||
    document.querySelector('.job-details-jobs-unified-top-card') ||
    document.querySelector('[class*="job-details"]') ||
    document.querySelector('main');
  if (main) {
    return findLargestTextBlock(main);
  }

  return '';
}

// ─── Google Jobs ───

function scrapeGoogleJobs(): ScrapedJob {
  let title = '';
  let company = '';
  let location = '';
  let description = '';

  // ── Find the visible job detail popup/panel ──
  // Google Jobs opens job details as a popup overlay. We need to scope
  // queries to that popup, otherwise we pick up data from job cards in the sidebar.
  let scope: Element | Document = document;

  // Strategy A: Use elementFromPoint to find what's visually on top (the popup)
  // The popup is typically centered in the viewport
  const probePoints = [
    { x: window.innerWidth * 0.45, y: window.innerHeight * 0.3 },
    { x: window.innerWidth * 0.5, y: window.innerHeight * 0.4 },
    { x: window.innerWidth * 0.55, y: window.innerHeight * 0.25 },
  ];

  for (const pt of probePoints) {
    const el = document.elementFromPoint(pt.x, pt.y);
    if (!el) continue;

    // Walk up from the hit element to find a job detail container
    let container: Element | null = el;
    while (container && container !== document.body && container !== document.documentElement) {
      const text = container.textContent || '';
      const textLen = text.trim().length;
      // A job detail popup/panel: has substantial content, contains description keywords
      if (textLen > 300 && textLen < document.body.textContent!.length * 0.85) {
        const lower = text.toLowerCase();
        if (lower.includes('job description') || lower.includes('qualifications') || lower.includes('responsibilities')) {
          // Verify it also has a potential job title (h2)
          const h2s = container.querySelectorAll('h2');
          for (const h2 of h2s) {
            const t = h2.textContent?.trim() || '';
            if (t.length >= 5 && t.length < 200 && !t.toLowerCase().includes('job description')) {
              scope = container;
              break;
            }
          }
          if (scope !== document) break;
        }
      }
      container = container.parentElement;
    }
    if (scope !== document) break;
  }

  // Strategy B: role="dialog"
  if (scope === document) {
    const dialog = document.querySelector('[role="dialog"]');
    if (dialog && dialog.textContent && dialog.textContent.trim().length > 200) {
      scope = dialog;
    }
  }

  // Strategy C: Find close/dismiss button and walk up to popup container
  if (scope === document) {
    const closeButtons = document.querySelectorAll('[aria-label*="lose"], [aria-label*="ismiss"], [data-tooltip*="lose"]');
    for (const btn of closeButtons) {
      let container: Element | null = btn;
      for (let up = 0; up < 10 && container; up++) {
        container = container.parentElement;
        if (container && container.textContent) {
          const text = container.textContent;
          if (text.trim().length > 300 && text.toLowerCase().includes('job description')) {
            if (container.tagName !== 'BODY' && container.tagName !== 'HTML') {
              scope = container;
              break;
            }
          }
        }
      }
      if (scope !== document) break;
    }
  }

  // ── JSON-LD fallback (only if no popup scope found) ──
  if (scope === document) {
    const ldJsonEls = document.querySelectorAll('script[type="application/ld+json"]');
    for (const el of ldJsonEls) {
      try {
        const data = JSON.parse(el.textContent || '');
        const job = data['@type'] === 'JobPosting' ? data : null;
        if (job) {
          title = job.title || '';
          company = job.hiringOrganization?.name || '';
          if (job.jobLocation?.address) {
            const addr = job.jobLocation.address;
            location = [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean).join(', ');
          }
          if (job.description) {
            const tmp = document.createElement('div');
            tmp.innerHTML = job.description;
            description = htmlToFormattedText(tmp);
          }
          break;
        }
      } catch { /* ignore */ }
    }
  }

  // ── Extract title from scope ──
  if (!title) {
    const skipPatterns = ['accessibility', 'search result', 'people also', 'filter', 'related search', 'more job', 'job type', 'date posted'];
    const h2s = scope.querySelectorAll('h2');
    for (const h2 of h2s) {
      const text = h2.textContent?.trim() || '';
      if (text.length >= 5 && text.length < 200) {
        const lower = text.toLowerCase();
        if (!skipPatterns.some((p) => lower.includes(p)) && lower !== 'jobs' && lower !== 'job description' && lower !== 'full job description') {
          title = text;
          break;
        }
      }
    }
  }

  // ── Extract company + location from scope ──
  // Google Jobs shows "Company · Location · via Source" or "Company\nLocation\nvia Source"
  if (!company) {
    // First try the "·" separator pattern in leaf/near-leaf elements
    const allEls = scope.querySelectorAll('div, span');
    for (const el of allEls) {
      if (el.children.length > 5) continue;
      const text = el.textContent?.trim() || '';
      if (text.includes('·') && text.length > 5 && text.length < 200) {
        const parts = text.split('·').map((p) => p.trim());
        if (parts.length >= 2 && parts.some((p) => p.toLowerCase().startsWith('via '))) {
          company = parts[0] || '';
          const locParts = parts.slice(1).filter((p) => !p.toLowerCase().startsWith('via '));
          location = locParts.join(', ');
          break;
        }
      }
    }
  }

  // Company from text immediately after the title h2 within scope
  if (!company && title) {
    const h2s = scope.querySelectorAll('h2');
    for (const h2 of h2s) {
      if (h2.textContent?.trim() === title) {
        // Look at siblings/nearby elements for company name
        let sibling = h2.nextElementSibling;
        for (let s = 0; s < 5 && sibling; s++) {
          const text = sibling.textContent?.trim() || '';
          if (text.length > 1 && text.length < 100 && !text.toLowerCase().includes('job description')) {
            // Could be "Company · via Source" or just "Company"
            if (text.includes('·')) {
              const parts = text.split('·').map((p) => p.trim());
              company = parts[0];
              const locParts = parts.slice(1).filter((p) => !p.toLowerCase().startsWith('via '));
              if (locParts.length > 0 && !location) location = locParts.join(', ');
            } else if (!company) {
              company = text;
            }
            break;
          }
          sibling = sibling.nextElementSibling;
        }
        // Also check parent's children
        if (!company) {
          const parent = h2.parentElement;
          if (parent) {
            const children = parent.querySelectorAll(':scope > *');
            let foundTitle = false;
            for (const child of children) {
              if (child === h2) { foundTitle = true; continue; }
              if (!foundTitle) continue;
              const text = child.textContent?.trim() || '';
              if (text.length > 1 && text.length < 100) {
                if (text.includes('·')) {
                  company = text.split('·')[0].trim();
                } else {
                  company = text;
                }
                break;
              }
            }
          }
        }
        break;
      }
    }
  }

  // ── Extract description from scope ──
  if (!description) {
    const headings = scope.querySelectorAll('h2, h3, [role="heading"], span, div');
    for (const heading of headings) {
      const text = heading.textContent?.trim().toLowerCase() || '';
      if (text === 'job description' || text === 'full job description') {
        let descContainer = heading.nextElementSibling;
        if (!descContainer || (descContainer.textContent?.trim().length || 0) < 100) {
          const parent = heading.parentElement;
          if (parent) descContainer = parent.nextElementSibling;
        }
        if (descContainer && descContainer.textContent!.trim().length > 50) {
          description = htmlToFormattedText(descContainer);
          break;
        }
      }
    }
  }

  // Description fallback: section keywords
  if (!description) {
    const sectionKeywords = ['qualifications', 'responsibilities', 'requirements', 'benefits', 'about the role'];
    const headings = scope.querySelectorAll('h2, h3, [role="heading"]');
    for (const heading of headings) {
      const text = heading.textContent?.trim().toLowerCase() || '';
      if (sectionKeywords.some((kw) => text.includes(kw))) {
        let container = heading.closest('[jscontroller]') || heading.closest('div[data-ved]');
        if (!container) container = heading.parentElement?.parentElement?.parentElement || null;
        if (container && container.textContent!.trim().length > 200) {
          description = htmlToFormattedText(container);
          break;
        }
      }
    }
  }

  // Final fallback: largest text block
  if (!description) {
    description = scrapeGenericDescription();
  }

  return { title, company, location, description, skills: [], url: '', platform: '' };
}

// ─── Indeed ───

function scrapeIndeed(): ScrapedJob {
  return {
    title: getText('.jobsearch-JobInfoHeader-title') || getText('h1') || '',
    company: getText('[data-company-name]') || getText('.jobsearch-InlineCompanyRating-companyHeader') || '',
    location: getText('.jobsearch-JobInfoHeader-subtitle .jobsearch-JobInfoHeader-subtitle-location') || getText('[class*="location"]') || '',
    description: findDescription(['#jobDescriptionText', '.jobsearch-jobDescriptionText', '[class*="jobDescription"]']) || scrapeGenericDescription(),
    skills: [],
    url: '', platform: '',
  };
}

// ─── Glassdoor ───

function scrapeGlassdoor(): ScrapedJob {
  return {
    title: getText('[data-test="job-title"]') || getText('h1') || '',
    company: getText('[data-test="employer-name"]') || getText('.employerName') || '',
    location: getText('[data-test="job-location"]') || getText('.location') || '',
    description: findDescription(['[class*="JobDescription"]', '.desc', '#JobDescriptionContainer', '[class*="jobDescription"]']) || scrapeGenericDescription(),
    skills: [],
    url: '', platform: '',
  };
}

// ─── Workday ───

function scrapeWorkday(): ScrapedJob {
  // Workday job search pages show a list on the left and a detail panel on the right.
  // We must scope queries to the detail panel to avoid scraping the wrong job.
  let scope: Element | Document = document;

  // Strategy A: Find the job detail panel via role="dialog" or close button
  const dialog = document.querySelector('[role="dialog"]');
  if (dialog && dialog.textContent && dialog.textContent.trim().length > 200) {
    scope = dialog;
  }

  // Strategy B: Find via close button (X) — walk up to its container
  if (scope === document) {
    const closeButtons = document.querySelectorAll(
      'button[aria-label*="close" i], button[aria-label*="Close"], [data-automation-id="closeButton"], [aria-label="close"]'
    );
    for (const btn of closeButtons) {
      let container: Element | null = btn;
      for (let up = 0; up < 8 && container; up++) {
        container = container.parentElement;
        if (container && container.textContent) {
          const textLen = container.textContent.trim().length;
          if (textLen > 300 && textLen < document.body.textContent!.length * 0.85) {
            const lower = container.textContent.toLowerCase();
            if (lower.includes('job description') || lower.includes('qualifications') ||
                lower.includes('responsibilities') || lower.includes('company overview') ||
                lower.includes('about the role')) {
              scope = container;
              break;
            }
          }
        }
      }
      if (scope !== document) break;
    }
  }

  // Strategy C: Look for the main detail section by content keywords
  if (scope === document) {
    const sections = document.querySelectorAll('div, section, article');
    for (const section of sections) {
      const text = section.textContent || '';
      const textLen = text.trim().length;
      if (textLen > 300 && textLen < document.body.textContent!.length * 0.85) {
        const lower = text.toLowerCase();
        if ((lower.includes('job description') || lower.includes('company overview')) &&
            lower.includes('apply')) {
          // Verify it has a heading (job title)
          const h = section.querySelector('h1, h2, h3');
          if (h && h.textContent && h.textContent.trim().length > 3) {
            scope = section;
            break;
          }
        }
      }
    }
  }

  // Extract title from scope
  let title = '';
  const scopeTitle =
    scope.querySelector('[data-automation-id="jobTitle"]') ||
    scope.querySelector('h1 a') || scope.querySelector('h1') ||
    scope.querySelector('h2');
  if (scopeTitle) title = scopeTitle.textContent?.trim() || '';

  // Fallback: use the page URL which often contains the job title slug
  if (!title) {
    const urlMatch = window.location.pathname.match(/\/details\/([^/]+)/);
    if (urlMatch) title = urlMatch[1].replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // Extract company — often in document title or data attributes
  let company =
    (scope.querySelector('[data-automation-id="company"]') as HTMLElement)?.textContent?.trim() ||
    document.title.split(' - ').pop()?.trim() || '';

  // Extract location from scope
  let location =
    (scope.querySelector('[data-automation-id="location"]') as HTMLElement)?.textContent?.trim() || '';
  if (!location) {
    // Workday often shows location near icons or in specific divs
    const locEls = scope.querySelectorAll('[class*="location" i], dd, [class*="subtitle"]');
    for (const el of locEls) {
      const t = el.textContent?.trim() || '';
      if (t.length > 3 && t.length < 100 && !t.toLowerCase().includes('apply')) {
        location = t;
        break;
      }
    }
  }

  // Extract description from scope
  let description = '';
  const descEl = scope.querySelector('[data-automation-id="jobDescription"]') ||
    scope.querySelector('[class*="jobDescription" i]') ||
    scope.querySelector('[class*="job-description" i]');
  if (descEl && descEl.textContent && descEl.textContent.trim().length > 80) {
    description = htmlToFormattedText(descEl);
  }

  // Fallback: find headings like "Job Description", "Company Overview" within scope and grab everything after
  if (!description) {
    const headings = scope.querySelectorAll('h2, h3, h4, strong, b, [role="heading"]');
    const descParts: string[] = [];
    for (const heading of headings) {
      const hText = heading.textContent?.trim().toLowerCase() || '';
      if (hText.includes('company overview') || hText.includes('department overview') ||
          hText.includes('job description') || hText.includes('qualifications') ||
          hText.includes('responsibilities') || hText.includes('about the role') ||
          hText.includes('what you') || hText.includes('requirements')) {
        // Grab the heading's parent section
        const section = heading.closest('section') || heading.closest('div') || heading.parentElement;
        if (section && section.textContent && section.textContent.trim().length > 50) {
          descParts.push(htmlToFormattedText(section));
        }
      }
    }
    if (descParts.length > 0) {
      description = descParts.join('\n\n');
    }
  }

  // Final fallback: largest text block within scope
  if (!description && scope !== document) {
    description = findLargestTextBlock(scope as Element);
  }
  if (!description) {
    description = scrapeGenericDescription();
  }

  return { title, company, location, description, skills: [], url: '', platform: '' };
}

// ─── Greenhouse ───

function scrapeGreenhouse(): ScrapedJob {
  return {
    title: getText('.app-title') || getText('h1') || '',
    company: getText('.company-name') || document.title.split(' at ')[1]?.split(' - ')[0] || '',
    location: getText('.location') || '',
    description: findDescription(['#content .content', '#content', '.content']) || scrapeGenericDescription(),
    skills: [],
    url: '', platform: '',
  };
}

// ─── Lever ───

function scrapeLever(): ScrapedJob {
  return {
    title: getText('.posting-headline h2') || getText('h2') || '',
    company: getText('.posting-headline .company-name') || '',
    location: getText('.posting-categories .location') || getText('.location') || '',
    description: findDescription(['.posting-page .content', '[data-qa="job-description"]', '.posting-page']) || scrapeGenericDescription(),
    skills: [],
    url: '', platform: '',
  };
}

// ─── Google Forms ───

function scrapeGoogleForms(): ScrapedJob {
  // Title: form title from heading or document title
  const title =
    getText('div[role="heading"][aria-level="1"]') ||
    getText('.freebirdFormviewerViewHeaderTitle') ||
    getText('[data-document-title]') ||
    getText('h1') ||
    document.title.replace(/\s*-\s*Google Forms\s*$/i, '').trim() ||
    '';

  // Company: try to parse from document title (e.g., "Job Title - Company Name")
  let company = '';
  const docTitle = document.title.replace(/\s*-\s*Google Forms\s*$/i, '').trim();
  const dashParts = docTitle.split(/\s*[-|]\s*/);
  if (dashParts.length >= 2) {
    // If title is the first part, company is often the second
    company = dashParts.length > 2 ? dashParts[1] : dashParts[1] || '';
  }

  // Description: form description + all question texts
  const descParts: string[] = [];

  // Form description/subtitle
  const formDesc =
    getText('.freebirdFormviewerViewHeaderDescription') ||
    getText('[dir="auto"][class*="Description"]') ||
    '';
  if (formDesc) descParts.push(formDesc);

  // Each question item — collect all question labels to form a "description"
  const questionItems = document.querySelectorAll(
    'div[role="listitem"], .freebirdFormviewerComponentsQuestionBaseRoot'
  );
  for (const item of questionItems) {
    const heading = item.querySelector('div[role="heading"], [data-params], span[class*="Question"]');
    const questionText = heading?.textContent?.trim() || '';
    if (questionText && questionText.length > 2) {
      descParts.push(`- ${questionText}`);
    }
  }

  const description = descParts.join('\n');

  return { title, company, location: '', description, skills: [], url: '', platform: '' };
}

// ─── Ashby ───

function scrapeAshby(): ScrapedJob {
  return {
    title: getText('h1[class*="title"]') || getText('h1') || '',
    company: getText('[class*="company"]') || getText('[class*="org"]') || document.title.split(' - ').pop()?.trim() || '',
    location: getText('[class*="location"]') || '',
    description: findDescription([
      '[class*="job-description"]',
      '[class*="jobDescription"]',
      '.ashby-job-posting-description',
      '[data-testid="job-description"]',
    ]) || scrapeGenericDescription(),
    skills: [],
    url: '', platform: '',
  };
}

// ─── SmartRecruiters ───

function scrapeSmartRecruiters(): ScrapedJob {
  return {
    title: getText('h1.job-title') || getText('.job-title') || getText('h1') || '',
    company: getText('.company-name') || getText('[class*="company"]') || '',
    location: getText('.job-location') || getText('[class*="location"]') || '',
    description: findDescription([
      '.job-description',
      '.job-sections',
      '[class*="job-description"]',
      '[class*="jobDescription"]',
    ]) || scrapeGenericDescription(),
    skills: [],
    url: '', platform: '',
  };
}

// ─── Generic (works on any page) ───

function scrapeGeneric(): ScrapedJob {
  // Strategy 0: Try JSON-LD structured data first (works on many job boards)
  const ldResult = scrapeJsonLd();
  if (ldResult && ldResult.title && ldResult.description) {
    return ldResult;
  }

  // Strategy 1: CSS selectors for common job page patterns
  let title =
    getText('[class*="job-title" i]') ||
    getText('[class*="jobTitle"]') ||
    getText('[id*="job-title"]') ||
    getText('[id*="jobTitle"]') ||
    getText('[data-testid*="title"]') ||
    getText('[data-automation-id="jobTitle"]') ||
    '';

  // Strategy 2: h1 — but filter out navigation/generic headings
  if (!title) {
    const h1s = document.querySelectorAll('h1');
    const skipWords = ['accessibility', 'search', 'login', 'sign in', 'home', 'menu', 'navigation', 'cookie'];
    for (const h1 of h1s) {
      const text = h1.textContent?.trim() || '';
      if (text.length >= 3 && text.length < 200) {
        const lower = text.toLowerCase();
        if (!skipWords.some((w) => lower.includes(w))) {
          title = text;
          break;
        }
      }
    }
  }

  // Strategy 3: Meta tags and page title
  if (!title) {
    title =
      document.querySelector('meta[property="og:title"]')?.getAttribute('content') ||
      document.querySelector('meta[name="twitter:title"]')?.getAttribute('content') ||
      document.title;
  }

  // Merge with any partial JSON-LD data
  let company = ldResult?.company || '';
  let location = ldResult?.location || '';

  // Company from DOM
  if (!company) {
    company =
      getText('[class*="company-name" i]') ||
      getText('[class*="companyName"]') ||
      getText('[class*="employer" i]') ||
      getText('[class*="organization" i]') ||
      getText('[data-testid*="company"]') ||
      getText('[itemprop="hiringOrganization"]') ||
      document.querySelector('meta[property="og:site_name"]')?.getAttribute('content') ||
      '';
  }

  // Location from DOM
  if (!location) {
    location =
      getText('[class*="job-location" i]') ||
      getText('[class*="jobLocation"]') ||
      getText('[class*="location" i]') ||
      getText('[itemprop="jobLocation"]') ||
      getText('[data-testid*="location"]') ||
      '';
  }

  const description = ldResult?.description || scrapeGenericDescription();

  return { title, company, location, description, skills: [], url: '', platform: '' };
}

// Extract job data from JSON-LD structured data (schema.org JobPosting)
function scrapeJsonLd(): ScrapedJob | null {
  const scripts = document.querySelectorAll('script[type="application/ld+json"]');
  for (const script of scripts) {
    try {
      let data = JSON.parse(script.textContent || '');
      // Handle arrays of objects
      if (Array.isArray(data)) {
        data = data.find((d: Record<string, unknown>) => d['@type'] === 'JobPosting') || null;
        if (!data) continue;
      }
      // Handle @graph pattern
      if (data['@graph']) {
        data = (data['@graph'] as Record<string, unknown>[]).find((d) => d['@type'] === 'JobPosting') || null;
        if (!data) continue;
      }
      if (data['@type'] !== 'JobPosting') continue;

      let description = '';
      if (data.description) {
        const tmp = document.createElement('div');
        tmp.innerHTML = data.description;
        description = htmlToFormattedText(tmp);
      }

      let loc = '';
      if (data.jobLocation) {
        const jl = Array.isArray(data.jobLocation) ? data.jobLocation[0] : data.jobLocation;
        if (typeof jl === 'string') {
          loc = jl;
        } else if (jl?.address) {
          const addr = typeof jl.address === 'string' ? jl.address : jl.address;
          if (typeof addr === 'string') {
            loc = addr;
          } else {
            loc = [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean).join(', ');
          }
        } else if (jl?.name) {
          loc = jl.name;
        }
      }

      return {
        title: data.title || '',
        company: data.hiringOrganization?.name || data.hiringOrganization?.sameAs || '',
        location: loc,
        description,
        skills: [],
        url: '',
        platform: '',
      };
    } catch { /* ignore */ }
  }
  return null;
}

function scrapeGenericDescription(): string {
  // Strategy 1: Common job description selectors
  const desc = findDescription([
    '[class*="job-description"]',
    '[class*="jobDescription"]',
    '[class*="job_description"]',
    '[id*="job-description"]',
    '[id*="jobDescription"]',
    '[id*="job_description"]',
    '[class*="description-content"]',
    '[class*="posting-description"]',
    '[data-testid*="description"]',
    '[data-qa*="description"]',
    '[itemprop="description"]',
    '.job-description',
    '#job-description',
  ]);
  if (desc) return desc;

  // Strategy 2: Find headings that indicate a job description
  const descHeadingPatterns = [
    'job description', 'about the job', 'about the role', 'about this role',
    'the role', 'role description', 'position description', 'what you\'ll do',
    'responsibilities', 'overview', 'description',
  ];

  const allHeadings = document.querySelectorAll('h1, h2, h3, h4, strong, b');
  for (const heading of allHeadings) {
    const headingText = heading.textContent?.trim().toLowerCase() || '';
    if (descHeadingPatterns.some((p) => headingText.includes(p))) {
      // Get the parent section/container
      const container = heading.closest('section') || heading.closest('article') ||
        heading.closest('[class*="content"]') || heading.closest('[class*="body"]') ||
        heading.parentElement?.parentElement;
      if (container && container.textContent!.trim().length > 100) {
        return htmlToFormattedText(container);
      }
    }
  }

  // Strategy 3: article or main content
  const mainDesc = findDescription(['article', '[role="main"]', 'main', '.content', '#content']);
  if (mainDesc) return mainDesc;

  // Strategy 4: Check same-origin iframes for embedded job descriptions
  const iframeDesc = scrapeIframeDescription();
  if (iframeDesc) return iframeDesc;

  // Strategy 5: Find the largest text block on the page
  const body = document.querySelector('main') || document.querySelector('[role="main"]') || document.body;
  return findLargestTextBlock(body);
}

// Check same-origin iframes for job description content
function scrapeIframeDescription(): string {
  const iframes = document.querySelectorAll('iframe');
  for (const iframe of iframes) {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) continue;
      const body = doc.body;
      if (!body) continue;
      const text = body.textContent?.trim() || '';
      if (text.length > 200) {
        const lower = text.toLowerCase();
        if (lower.includes('responsibilities') || lower.includes('qualifications') ||
            lower.includes('requirements') || lower.includes('job description') ||
            lower.includes('about the role')) {
          return htmlToFormattedText(body);
        }
      }
    } catch {
      // Cross-origin iframe — cannot access, skip
    }
  }
  return '';
}

// Find the div/section with the most text content (likely the JD)
// Uses scored ranking to prefer content-rich blocks over navigation/sidebar
function findLargestTextBlock(container: Element): string {
  const candidates: { el: Element; score: number }[] = [];
  const blocks = container.querySelectorAll('div, section, article, [class*="content"]');
  const containerTextLen = container.textContent?.length || 1;

  for (const block of blocks) {
    const text = block.textContent?.trim() || '';
    if (text.length < 200 || text.length > 15000) continue;

    // Skip blocks that are likely navigation/sidebar
    const cls = (block.className || '').toLowerCase();
    const role = block.getAttribute('role') || '';
    if (role === 'navigation' || role === 'banner' || role === 'complementary') continue;
    if (cls.includes('nav') || cls.includes('sidebar') || cls.includes('header') || cls.includes('footer') || cls.includes('menu')) continue;

    const ratio = text.length / containerTextLen;
    if (ratio > 0.9) continue; // Basically the whole page

    // Text density: text length vs number of direct children (fewer = more prose-like)
    const childCount = block.children.length || 1;
    const density = text.length / childCount;

    // Bonus for being inside main/article
    const inMain = block.closest('main, article, [role="main"]') !== null;
    // Bonus for job-related class names
    const hasJobClass = cls.includes('description') || cls.includes('content') || cls.includes('body') || cls.includes('detail');

    let score = text.length;
    score *= (density > 50 ? 1.5 : 1.0);
    score *= (inMain ? 1.3 : 1.0);
    score *= (hasJobClass ? 1.4 : 1.0);
    score *= (ratio < 0.5 ? 1.2 : 1.0); // Prefer blocks that are not most of the page

    candidates.push({ el: block, score });
  }

  if (candidates.length === 0) return '';

  candidates.sort((a, b) => b.score - a.score);
  return htmlToFormattedText(candidates[0].el);
}
