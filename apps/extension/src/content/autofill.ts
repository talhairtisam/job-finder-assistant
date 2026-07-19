/// <reference types="chrome" />

interface FormField {
  index: number;
  tag: string; // input, textarea, select
  type: string; // text, email, tel, select, textarea, etc.
  name: string;
  id: string;
  placeholder: string;
  label: string;
  ariaLabel: string;
  autocomplete: string;
  options?: string[]; // for select elements
  currentValue: string;
  required: boolean;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'SCAN_FORM') {
    // Scroll page to trigger lazy-loaded fields, expand collapsed sections, then scan
    scrollToRevealAllFields()
      .then(() => expandCollapsedSections())
      .then(() => {
        const fields = scanFormFields();
        // Only respond if we found fields — this lets iframe frames with the actual
        // form respond instead of the main frame returning empty results
        if (fields.length > 0) {
          sendResponse({ fields });
        } else {
          // Check if this is the top frame — if so, respond with empty to avoid timeout
          if (window === window.top) {
            sendResponse({ fields: [] });
          }
          // Sub-frames with no fields: don't respond, let other frames answer
        }
      });
    return true; // async response
  }

  if (message.type === 'FILL_FORM') {
    fillForm(message.values).then((result) => {
      sendResponse(result);
    });
    return true; // async response
  }
});

// Scroll through the page to trigger lazy-loaded form fields,
// then scroll back to the original position.
async function scrollToRevealAllFields(): Promise<void> {
  const scrollHeight = document.documentElement.scrollHeight;
  const viewportHeight = window.innerHeight;
  const originalScrollY = window.scrollY;

  let currentY = 0;
  while (currentY < scrollHeight) {
    currentY += viewportHeight;
    window.scrollTo({ top: currentY, behavior: 'instant' as ScrollBehavior });
    await new Promise((r) => setTimeout(r, 80));
  }

  // Scroll back to original position
  window.scrollTo({ top: originalScrollY, behavior: 'instant' as ScrollBehavior });
  await new Promise((r) => setTimeout(r, 100));
}

// Expand collapsed "Add" sections (Education, Experience, etc.)
// so their form fields become visible for scanning.
async function expandCollapsedSections(): Promise<void> {
  const sectionKeywords = ['education', 'experience', 'work experience', 'employment', 'certification', 'certificate', 'language', 'skill'];
  const addPatterns = [/^\+?\s*add\b/i, /^add\s+(new|another|more)/i];

  // Find buttons/links that look like "+ Add" within relevant sections
  const clickables = document.querySelectorAll('button, a, [role="button"], [tabindex="0"]');
  const toClick: HTMLElement[] = [];

  for (const el of clickables) {
    if (!isVisible(el as HTMLElement)) continue;
    const text = el.textContent?.trim() || '';
    const isAddBtn = addPatterns.some((p) => p.test(text));
    if (!isAddBtn) continue;

    // Check if this button is within or near a section heading that matches our keywords
    const sectionContext = findSectionContext(el as HTMLElement);
    if (sectionContext && sectionKeywords.some((kw) => sectionContext.toLowerCase().includes(kw))) {
      toClick.push(el as HTMLElement);
    } else if (text.toLowerCase().includes('education') || text.toLowerCase().includes('experience') || text.toLowerCase().includes('employment')) {
      // The button text itself contains the section name
      toClick.push(el as HTMLElement);
    }
  }

  // Click each "+ Add" button and wait for DOM to update
  for (const btn of toClick) {
    try {
      btn.click();
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 500)); // Wait for form to expand
    } catch { /* ignore click errors */ }
  }

  // Extra wait for any animations/transitions
  if (toClick.length > 0) {
    await new Promise((r) => setTimeout(r, 300));
  }
}

// Find the section heading context for an element (e.g., "Education", "Experience")
function findSectionContext(el: HTMLElement): string | null {
  // Walk up to find a section container with a heading
  let container: HTMLElement | null = el;
  for (let up = 0; up < 6 && container; up++) {
    container = container.parentElement;
    if (!container) break;

    // Check for headings within this container
    const heading = container.querySelector('h1, h2, h3, h4, h5, h6, [class*="heading"], [class*="title"], legend');
    if (heading) {
      const text = heading.textContent?.trim() || '';
      if (text.length > 2 && text.length < 100) return text;
    }

    // Check for text that looks like a section label (e.g., "Education (Optional)")
    const firstChild = container.firstElementChild;
    if (firstChild && firstChild !== el) {
      const text = firstChild.textContent?.trim() || '';
      if (text.length > 3 && text.length < 60) return text;
    }
  }

  // Check previous siblings for section headings
  let sibling = el.parentElement?.previousElementSibling;
  for (let s = 0; s < 3 && sibling; s++) {
    const tag = sibling.tagName.toLowerCase();
    if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
      return sibling.textContent?.trim() || null;
    }
    const text = sibling.textContent?.trim() || '';
    if (text.length > 3 && text.length < 60) return text;
    sibling = sibling.previousElementSibling;
  }

  return null;
}

// Scan all visible form fields on the page
function scanFormFields(): FormField[] {
  const fields: FormField[] = [];
  let index = 0;
  const scannedElements = new Set<Element>(); // Track to prevent duplicates with Google Forms

  // Text inputs, date inputs, and textareas
  const inputs = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input[type="password"], input[type="date"], input[type="month"], input:not([type]), textarea'
  );

  inputs.forEach((input) => {
    if (!isVisible(input)) return;
    // Skip password fields and hidden inputs
    if (input instanceof HTMLInputElement && input.type === 'password') return;
    if (input instanceof HTMLInputElement && input.type === 'hidden') return;
    scannedElements.add(input);

    fields.push({
      index: index++,
      tag: input.tagName.toLowerCase(),
      type: input instanceof HTMLTextAreaElement ? 'textarea' : (input.type || 'text'),
      name: input.name || '',
      id: input.id || '',
      placeholder: input.placeholder || '',
      label: getLabelText(input) || '',
      ariaLabel: input.getAttribute('aria-label') || '',
      autocomplete: input.getAttribute('autocomplete') || '',
      currentValue: input.value || '',
      required: input.required || input.getAttribute('aria-required') === 'true',
    });
  });

  // Select dropdowns
  const selects = document.querySelectorAll<HTMLSelectElement>('select');
  selects.forEach((select) => {
    if (!isVisible(select)) return;
    scannedElements.add(select);
    fields.push({
      index: index++,
      tag: 'select',
      type: 'select',
      name: select.name || '',
      id: select.id || '',
      placeholder: '',
      label: getLabelText(select) || '',
      ariaLabel: select.getAttribute('aria-label') || '',
      autocomplete: select.getAttribute('autocomplete') || '',
      options: Array.from(select.options).map((o) => o.text.trim()).filter(Boolean),
      currentValue: select.options[select.selectedIndex]?.text?.trim() || '',
      required: select.required || select.getAttribute('aria-required') === 'true',
    });
  });

  // Checkboxes (e.g., "I currently work here", "I agree to terms")
  const checkboxes = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  checkboxes.forEach((cb) => {
    if (!isVisible(cb)) return;
    const label = getLabelText(cb) || cb.name || '';
    if (!label) return;
    scannedElements.add(cb);
    fields.push({
      index: index++,
      tag: 'checkbox',
      type: 'checkbox',
      name: cb.name || '',
      id: cb.id || '',
      placeholder: '',
      label,
      ariaLabel: cb.getAttribute('aria-label') || '',
      autocomplete: '',
      options: ['true', 'false'],
      currentValue: cb.checked ? 'true' : 'false',
      required: cb.required,
    });
  });

  // Radio button groups
  const radioGroups = new Map<string, HTMLInputElement[]>();
  document.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((radio) => {
    if (!isVisible(radio)) return;
    const groupName = radio.name || radio.id;
    if (!groupName) return;
    if (!radioGroups.has(groupName)) radioGroups.set(groupName, []);
    radioGroups.get(groupName)!.push(radio);
  });

  radioGroups.forEach((radios, groupName) => {
    const options = radios.map((r) => {
      const lbl = getLabelText(r) || r.value || '';
      return lbl;
    }).filter(Boolean);
    radios.forEach((r) => scannedElements.add(r));

    const checked = radios.find((r) => r.checked);
    fields.push({
      index: index++,
      tag: 'radio',
      type: 'radio',
      name: groupName,
      id: radios[0]?.id || '',
      placeholder: '',
      label: getGroupLabel(radios[0]) || groupName,
      ariaLabel: radios[0]?.getAttribute('aria-label') || '',
      autocomplete: '',
      options,
      currentValue: checked ? (getLabelText(checked) || checked.value) : '',
      required: radios.some((r) => r.required),
    });
  });

  // ─── Google Forms field detection ───
  // Google Forms uses custom DOM controls (div-based radios/checkboxes/dropdowns)
  // instead of native form elements. Detect them by their role attributes.
  const gFormQuestions = document.querySelectorAll('div[role="listitem"]');
  if (gFormQuestions.length > 0) {
    for (const question of gFormQuestions) {
      const headingEl = question.querySelector('div[role="heading"], [data-params], span[class*="Question"]');
      const label = headingEl?.textContent?.trim() || '';
      if (!label || label.length < 2) continue;
      const isRequired = question.querySelector('[aria-required="true"]') !== null;

      // Short answer text input
      const textInput = question.querySelector('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input:not([type])') as HTMLInputElement;
      if (textInput && !scannedElements.has(textInput) && isVisible(textInput)) {
        scannedElements.add(textInput);
        fields.push({
          index: index++,
          tag: 'input',
          type: textInput.type || 'text',
          name: textInput.name || '',
          id: textInput.id || '',
          placeholder: textInput.placeholder || '',
          label,
          ariaLabel: textInput.getAttribute('aria-label') || '',
          autocomplete: textInput.getAttribute('autocomplete') || '',
          currentValue: textInput.value || '',
          required: isRequired,
        });
        continue;
      }

      // Long answer textarea
      const textarea = question.querySelector('textarea') as HTMLTextAreaElement;
      if (textarea && !scannedElements.has(textarea) && isVisible(textarea)) {
        scannedElements.add(textarea);
        fields.push({
          index: index++,
          tag: 'textarea',
          type: 'textarea',
          name: textarea.name || '',
          id: textarea.id || '',
          placeholder: textarea.placeholder || '',
          label,
          ariaLabel: textarea.getAttribute('aria-label') || '',
          autocomplete: '',
          currentValue: textarea.value || '',
          required: isRequired,
        });
        continue;
      }

      // Google Forms radio buttons (div[role="radio"])
      const gRadios = question.querySelectorAll('div[role="radio"]');
      if (gRadios.length > 0) {
        const options = Array.from(gRadios)
          .map((r) => r.getAttribute('data-value') || r.textContent?.trim() || '')
          .filter(Boolean);
        const checked = question.querySelector('div[role="radio"][aria-checked="true"]');
        fields.push({
          index: index++,
          tag: 'radio',
          type: 'gform-radio',
          name: label,
          id: '',
          placeholder: '',
          label,
          ariaLabel: '',
          autocomplete: '',
          options,
          currentValue: checked?.getAttribute('data-value') || checked?.textContent?.trim() || '',
          required: isRequired,
        });
        continue;
      }

      // Google Forms checkboxes (div[role="checkbox"])
      const gCheckboxes = question.querySelectorAll('div[role="checkbox"]');
      if (gCheckboxes.length > 0) {
        const options = Array.from(gCheckboxes)
          .map((c) => c.getAttribute('data-value') || c.textContent?.trim() || '')
          .filter(Boolean);
        fields.push({
          index: index++,
          tag: 'checkbox',
          type: 'gform-checkbox',
          name: label,
          id: '',
          placeholder: '',
          label,
          ariaLabel: '',
          autocomplete: '',
          options,
          currentValue: Array.from(gCheckboxes)
            .filter((c) => c.getAttribute('aria-checked') === 'true')
            .map((c) => c.getAttribute('data-value') || c.textContent?.trim())
            .join(', '),
          required: isRequired,
        });
        continue;
      }

      // Google Forms dropdown (div[role="listbox"])
      const listbox = question.querySelector('div[role="listbox"]');
      if (listbox) {
        const optionEls = listbox.querySelectorAll('div[role="option"], [data-value]');
        const options = Array.from(optionEls)
          .map((o) => o.getAttribute('data-value') || o.textContent?.trim() || '')
          .filter(Boolean);
        const selected = listbox.querySelector('[aria-selected="true"]');
        fields.push({
          index: index++,
          tag: 'select',
          type: 'gform-listbox',
          name: label,
          id: '',
          placeholder: '',
          label,
          ariaLabel: '',
          autocomplete: '',
          options,
          currentValue: selected?.textContent?.trim() || '',
          required: isRequired,
        });
        continue;
      }
    }
  }

  // ─── Custom dropdown detection (React Select, Material UI, etc.) ───
  const customDropdowns = document.querySelectorAll(
    'div[role="combobox"], [class*="select__control"], [class*="MuiSelect"]'
  );
  for (const dropdown of customDropdowns) {
    // Skip if already captured as a Google Forms field or native element
    if (dropdown.closest('div[role="listitem"]')) continue;
    if (scannedElements.has(dropdown)) continue;
    if (!isVisible(dropdown as HTMLElement)) continue;

    const ariaLabelledBy = dropdown.getAttribute('aria-labelledby');
    const dropdownLabel = getLabelText(dropdown as HTMLElement) ||
      dropdown.getAttribute('aria-label') ||
      (ariaLabelledBy ? document.getElementById(ariaLabelledBy)?.textContent?.trim() : null) ||
      '';
    if (!dropdownLabel || dropdownLabel.length < 2) continue;

    const optionEls = dropdown.querySelectorAll('[role="option"], [data-value]');
    const options = Array.from(optionEls).map((o) => o.textContent?.trim() || '').filter(Boolean);
    const currentValue = dropdown.querySelector('[class*="singleValue"], [class*="placeholder"], [class*="MuiSelect-select"]')?.textContent?.trim() || '';

    scannedElements.add(dropdown);
    fields.push({
      index: index++,
      tag: 'select',
      type: 'custom-dropdown',
      name: '',
      id: dropdown.id || '',
      placeholder: '',
      label: dropdownLabel,
      ariaLabel: dropdown.getAttribute('aria-label') || '',
      autocomplete: '',
      options: options.length > 0 ? options : undefined,
      currentValue,
      required: dropdown.getAttribute('aria-required') === 'true',
    });
  }

  return fields;
}

// Fill form with pre-computed values from AI
// IMPORTANT: Element enumeration order MUST match scanFormFields exactly:
//   text/date inputs → selects → checkboxes → radio groups → gform fields → custom dropdowns
async function fillForm(values: { index: number; value: string }[]): Promise<{ filled: string[]; failed: string[] }> {
  const filled: string[] = [];
  const failed: string[] = [];
  const scannedElements = new Set<Element>();

  // Build lookup of all visible form elements in order (must match scanFormFields)
  const elements: (HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)[] = [];
  const checkboxElements = new Map<number, HTMLInputElement>();
  const radioGroupElements = new Map<number, HTMLInputElement[]>();
  const gformRadioElements = new Map<number, NodeListOf<Element>>();
  const gformCheckboxElements = new Map<number, NodeListOf<Element>>();
  const gformListboxElements = new Map<number, Element>();
  const gformTextElements = new Map<number, HTMLInputElement | HTMLTextAreaElement>();
  const customDropdownElements = new Map<number, Element>();

  let index = 0;

  // 1. Text inputs, date inputs, and textareas (same selector as scanFormFields)
  const inputs = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input[type="password"], input[type="date"], input[type="month"], input:not([type]), textarea'
  );
  inputs.forEach((input) => {
    if (!isVisible(input)) return;
    if (input instanceof HTMLInputElement && input.type === 'password') return;
    if (input instanceof HTMLInputElement && input.type === 'hidden') return;
    scannedElements.add(input);
    elements[index] = input;
    index++;
  });

  // 2. Select dropdowns
  const selects = document.querySelectorAll<HTMLSelectElement>('select');
  selects.forEach((select) => {
    if (!isVisible(select)) return;
    scannedElements.add(select);
    elements[index] = select;
    index++;
  });

  // 3. Checkboxes (same filter as scanFormFields — only labeled ones)
  const checkboxes = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  checkboxes.forEach((cb) => {
    if (!isVisible(cb)) return;
    const label = getLabelText(cb) || cb.name || '';
    if (!label) return;
    scannedElements.add(cb);
    checkboxElements.set(index, cb);
    index++;
  });

  // 4. Radio groups
  const radioGroups = new Map<string, HTMLInputElement[]>();
  document.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((radio) => {
    if (!isVisible(radio)) return;
    const groupName = radio.name || radio.id;
    if (!groupName) return;
    if (!radioGroups.has(groupName)) radioGroups.set(groupName, []);
    radioGroups.get(groupName)!.push(radio);
  });
  radioGroups.forEach((radios) => {
    radios.forEach((r) => scannedElements.add(r));
    radioGroupElements.set(index, radios);
    index++;
  });

  // 5. Google Forms fields (must mirror scanFormFields enumeration exactly)
  const gFormQuestions = document.querySelectorAll('div[role="listitem"]');
  if (gFormQuestions.length > 0) {
    for (const question of gFormQuestions) {
      const headingEl = question.querySelector('div[role="heading"], [data-params], span[class*="Question"]');
      const label = headingEl?.textContent?.trim() || '';
      if (!label || label.length < 2) continue;

      const textInput = question.querySelector('input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input:not([type])') as HTMLInputElement;
      if (textInput && !scannedElements.has(textInput) && isVisible(textInput)) {
        scannedElements.add(textInput);
        gformTextElements.set(index, textInput);
        index++;
        continue;
      }

      const textarea = question.querySelector('textarea') as HTMLTextAreaElement;
      if (textarea && !scannedElements.has(textarea) && isVisible(textarea)) {
        scannedElements.add(textarea);
        gformTextElements.set(index, textarea);
        index++;
        continue;
      }

      const gRadios = question.querySelectorAll('div[role="radio"]');
      if (gRadios.length > 0) {
        gformRadioElements.set(index, gRadios);
        index++;
        continue;
      }

      const gCheckboxes = question.querySelectorAll('div[role="checkbox"]');
      if (gCheckboxes.length > 0) {
        gformCheckboxElements.set(index, gCheckboxes);
        index++;
        continue;
      }

      const listbox = question.querySelector('div[role="listbox"]');
      if (listbox) {
        gformListboxElements.set(index, listbox);
        index++;
        continue;
      }
    }
  }

  // 6. Custom dropdowns (must mirror scanFormFields enumeration exactly)
  const customDropdowns = document.querySelectorAll(
    'div[role="combobox"], [class*="select__control"], [class*="MuiSelect"]'
  );
  for (const dropdown of customDropdowns) {
    if (dropdown.closest('div[role="listitem"]')) continue;
    if (scannedElements.has(dropdown)) continue;
    if (!isVisible(dropdown as HTMLElement)) continue;

    const ariaLabelledBy = dropdown.getAttribute('aria-labelledby');
    const dropdownLabel = getLabelText(dropdown as HTMLElement) ||
      dropdown.getAttribute('aria-label') ||
      (ariaLabelledBy ? document.getElementById(ariaLabelledBy)?.textContent?.trim() : null) ||
      '';
    if (!dropdownLabel || dropdownLabel.length < 2) continue;

    scannedElements.add(dropdown);
    customDropdownElements.set(index, dropdown);
    index++;
  }

  // Now fill values
  for (const { index: idx, value } of values) {
    if (!value) continue;

    // Native checkbox
    if (checkboxElements.has(idx)) {
      const cb = checkboxElements.get(idx)!;
      const shouldCheck = value.toLowerCase() === 'true' || value.toLowerCase() === 'yes';
      cb.checked = shouldCheck;
      cb.dispatchEvent(new Event('change', { bubbles: true }));
      cb.dispatchEvent(new Event('input', { bubbles: true }));
      filled.push(`${cb.name || cb.id || 'checkbox'}: ${shouldCheck}`);
      continue;
    }

    // Native radio group
    if (radioGroupElements.has(idx)) {
      const radios = radioGroupElements.get(idx)!;
      const match = radios.find((r) => {
        const lbl = (getLabelText(r) || r.value || '').toLowerCase();
        return lbl.includes(value.toLowerCase()) || value.toLowerCase().includes(lbl);
      });
      if (match) {
        match.checked = true;
        match.dispatchEvent(new Event('change', { bubbles: true }));
        match.dispatchEvent(new Event('input', { bubbles: true }));
        filled.push(`${match.name}: ${value}`);
      } else {
        failed.push(`radio ${radios[0]?.name}: no match for "${value}"`);
      }
      continue;
    }

    // Google Forms text input or textarea
    if (gformTextElements.has(idx)) {
      const el = gformTextElements.get(idx)!;
      setNativeValue(el, value);
      filled.push(`gform-text: ${value.substring(0, 50)}`);
      continue;
    }

    // Google Forms radio buttons (div[role="radio"])
    if (gformRadioElements.has(idx)) {
      const radios = gformRadioElements.get(idx)!;
      const valueLower = value.toLowerCase();
      let matched = false;
      for (const radio of radios) {
        const radioValue = (radio.getAttribute('data-value') || radio.textContent?.trim() || '').toLowerCase();
        if (radioValue.includes(valueLower) || valueLower.includes(radioValue)) {
          (radio as HTMLElement).click();
          filled.push(`gform-radio: ${value}`);
          matched = true;
          break;
        }
      }
      if (!matched) failed.push(`gform-radio: no match for "${value}"`);
      continue;
    }

    // Google Forms checkboxes (div[role="checkbox"])
    if (gformCheckboxElements.has(idx)) {
      const gCheckboxes = gformCheckboxElements.get(idx)!;
      const valueParts = value.split(',').map((v) => v.trim().toLowerCase());
      for (const cb of gCheckboxes) {
        const cbValue = (cb.getAttribute('data-value') || cb.textContent?.trim() || '').toLowerCase();
        if (valueParts.some((v) => cbValue.includes(v) || v.includes(cbValue))) {
          if (cb.getAttribute('aria-checked') !== 'true') {
            (cb as HTMLElement).click();
          }
        }
      }
      filled.push(`gform-checkbox: ${value}`);
      continue;
    }

    // Google Forms listbox dropdown
    if (gformListboxElements.has(idx)) {
      const listbox = gformListboxElements.get(idx)!;
      (listbox as HTMLElement).click();
      await new Promise((r) => setTimeout(r, 300));
      const options = document.querySelectorAll('div[role="option"], [data-value]');
      let matched = false;
      for (const opt of options) {
        const optText = (opt.getAttribute('data-value') || opt.textContent?.trim() || '').toLowerCase();
        if (optText.includes(value.toLowerCase()) || value.toLowerCase().includes(optText)) {
          (opt as HTMLElement).click();
          filled.push(`gform-listbox: ${value}`);
          matched = true;
          break;
        }
      }
      if (!matched) failed.push(`gform-listbox: no match for "${value}"`);
      continue;
    }

    // Custom dropdown (React Select, Material UI, etc.)
    if (customDropdownElements.has(idx)) {
      const dropdown = customDropdownElements.get(idx)!;
      (dropdown as HTMLElement).click();
      await new Promise((r) => setTimeout(r, 300));
      const menuOptions = document.querySelectorAll('[role="option"], [class*="option"], [class*="MenuItem"]');
      let matched = false;
      for (const opt of menuOptions) {
        const optText = (opt.textContent?.trim() || '').toLowerCase();
        if (optText.includes(value.toLowerCase()) || value.toLowerCase().includes(optText)) {
          (opt as HTMLElement).click();
          filled.push(`custom-dropdown: ${value}`);
          matched = true;
          break;
        }
      }
      if (!matched) failed.push(`custom-dropdown: no match for "${value}"`);
      continue;
    }

    // Native input/textarea/select
    const el = elements[idx];
    if (!el) {
      failed.push(`index ${idx}: element not found`);
      continue;
    }

    if (el instanceof HTMLSelectElement) {
      const options = Array.from(el.options);
      const match = options.find(
        (o) => o.text.toLowerCase().includes(value.toLowerCase()) || o.value.toLowerCase().includes(value.toLowerCase())
      );
      if (match) {
        el.value = match.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        filled.push(`${el.name || el.id}: ${match.text}`);
      } else {
        failed.push(`${el.name || el.id}: no option matching "${value}"`);
      }
    } else {
      setNativeValue(el, value);
      filled.push(`${el.name || el.id || 'field'}: ${value.substring(0, 50)}`);
    }
  }

  return { filled, failed };
}

function isVisible(el: HTMLElement): boolean {
  if (el.offsetParent === null && el.style.position !== 'fixed') return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;

  // Element must have size
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;

  return true;
}

// Required for React-controlled inputs
function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
    'value'
  )?.set;

  if (nativeInputValueSetter) {
    nativeInputValueSetter.call(element, value);
  } else {
    element.value = value;
  }

  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.dispatchEvent(new Event('blur', { bubbles: true }));
}

function getLabelText(input: Element): string | null {
  let label: string | null = null;
  const stripNoise = (el: HTMLElement): string => {
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('svg, img, select, input, textarea, [class*="icon"], [class*="flag"]').forEach((n) => n.remove());
    return cleanLabel(clone.textContent?.trim().replace(/\s*\*\s*$/, '').trim() || '');
  };

  const isGoodLabel = (text: string | null | undefined): text is string => {
    if (!text) return false;
    const t = text.trim();
    // Reject empty, too short, too long, or looks like a Zoho/form ID
    return t.length > 1 && t.length < 120 && !/^rec[-_]form/i.test(t) && !/^[a-f0-9-]{20,}$/i.test(t);
  };

  // Strategy 1: label[for="id"]
  const id = (input as HTMLElement).id;
  if (id) {
    const labelEl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (labelEl) {
      const text = stripNoise(labelEl as HTMLElement);
      if (isGoodLabel(text)) label = text;
    }
  }

  // Strategy 2: input wrapped in <label>
  if (!label) {
    const parentLabel = input.closest('label');
    if (parentLabel) {
      const text = stripNoise(parentLabel);
      if (isGoodLabel(text)) label = text;
    }
  }

  // Strategy 3: aria-label or placeholder
  if (!label) {
    const el = input as HTMLElement;
    const ariaLabel = el.getAttribute('aria-label')?.trim();
    if (isGoodLabel(ariaLabel)) label = ariaLabel;
    if (!label) {
      const placeholder = (el as HTMLInputElement).placeholder?.trim();
      if (isGoodLabel(placeholder)) label = placeholder;
    }
  }

  // Strategy 4: Walk up the DOM checking for nearby label-like text
  // (handles Zoho, Greenhouse, Workday, Lever and similar form layouts)
  if (!label) {
    const el = input as HTMLElement;

    // 4a: Check parent's previous sibling (common: <div class="label">Text</div><div><input></div>)
    let container: HTMLElement | null = el.parentElement;
    for (let up = 0; up < 3 && container && !label; up++) {
      const prev = container.previousElementSibling;
      if (prev) {
        // Direct text check
        const text = stripNoise(prev as HTMLElement);
        if (isGoodLabel(text)) { label = text; break; }
        // Check for label/span inside the sibling
        const innerLabel = prev.querySelector('label, span, div, p');
        if (innerLabel) {
          const innerText = stripNoise(innerLabel as HTMLElement);
          if (isGoodLabel(innerText)) { label = innerText; break; }
        }
      }
      container = container.parentElement;
    }

    // 4b: Check for elements with class containing "label" or "field" in same container
    if (!label) {
      container = el.parentElement;
      for (let up = 0; up < 4 && container && !label; up++) {
        const labelEl = container.querySelector('[class*="label" i], [class*="Label"], [class*="fieldLabel"], [class*="field-label"]');
        if (labelEl && !labelEl.contains(input)) {
          const text = stripNoise(labelEl as HTMLElement);
          if (isGoodLabel(text)) { label = text; break; }
        }
        container = container.parentElement;
      }
    }

    // 4c: Table-based layout (Zoho often uses tables): check previous <td> in same <tr>
    if (!label) {
      const td = el.closest('td');
      if (td) {
        const prevTd = td.previousElementSibling;
        if (prevTd) {
          const text = stripNoise(prevTd as HTMLElement);
          if (isGoodLabel(text)) label = text;
        }
      }
    }

    // 4d: Check for data-label or title attributes
    if (!label) {
      const dataLabel = el.getAttribute('data-label') || el.getAttribute('title') || el.closest('[data-label]')?.getAttribute('data-label');
      if (isGoodLabel(dataLabel)) label = dataLabel!.trim();
    }
  }

  // Add section context (e.g., "Education > School" or "Experience > Job Title")
  if (label) {
    const sectionCtx = findSectionContext(input as HTMLElement);
    if (sectionCtx) {
      const cleanSection = cleanLabel(sectionCtx).replace(/\s*\(.*?\)\s*/g, '').trim();
      const labelLower = label.toLowerCase();
      // Only prefix if the section name isn't already in the label
      if (cleanSection.length > 2 && cleanSection.length < 40 && !labelLower.includes(cleanSection.toLowerCase())) {
        label = `${cleanSection} > ${label}`;
      }
    }
  }

  return label || null;
}

// Clean up label text: remove SVG fallback text, excessive whitespace, country codes, etc.
function cleanLabel(text: string): string {
  return text
    .replace(/SVGs?\s*not\s*supported\s*by\s*this\s*browser[.:;]?/gi, '')
    .replace(/\+\d{1,3}[A-Z][a-zA-Z\s]+(\+\d{1,3}[A-Z][a-zA-Z\s]+)*/g, '') // +92Pakistan+1United States...
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getGroupLabel(input: HTMLElement): string | null {
  // Check for fieldset > legend
  const fieldset = input.closest('fieldset');
  if (fieldset) {
    const legend = fieldset.querySelector('legend');
    if (legend) return legend.textContent?.trim() || null;
  }
  // Check for a nearby heading or label-like element
  const parent = input.closest('[role="group"], .form-group, .field-group');
  if (parent) {
    const heading = parent.querySelector('h1, h2, h3, h4, h5, h6, label, .label, [class*="label"]');
    if (heading) return heading.textContent?.trim() || null;
  }
  return null;
}
