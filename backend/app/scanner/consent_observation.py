"""Shared browser script for collecting visible consent interface evidence."""

CONSENT_OBSERVATION_SCRIPT = r"""() => {
    const candidateSelector = [
      'dialog', '[role="dialog"]', '[role="alertdialog"]', '[aria-modal="true"]',
      '[id*="cookie" i]', '[class*="cookie" i]', '[aria-label*="cookie" i]',
      '[id*="consent" i]', '[class*="consent" i]', '[aria-label*="consent" i]',
      '[id*="privacy" i]', '[class*="privacy" i]', '[aria-label*="privacy" i]',
      '[data-testid*="cookie" i]', '[data-testid*="consent" i]', '[data-testid*="privacy" i]',
      '[data-cy*="cookie" i]', '[data-cy*="consent" i]', '[data-cy*="privacy" i]'
    ].join(',');
    const visible = (element) => {
      if (!element || element.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
      for (let current = element; current && current !== document.documentElement; current = current.parentElement) {
        const style = window.getComputedStyle(current);
        if (style.display === 'none' || style.visibility === 'hidden' ||
            style.visibility === 'collapse' || Number(style.opacity || 1) <= 0) return false;
      }
      return element.getClientRects().length > 0;
    };
    const text = (element, max = 1600) =>
      (element.innerText || element.textContent || '').replace(/\s+/g, ' ').trim().slice(0, max);
    const identifiers = (element) => ({
      id: element.id || '',
      class_name: typeof element.className === 'string' ? element.className.slice(0, 240) : '',
      accessible_name: element.getAttribute('aria-label') || '',
      title: element.getAttribute('title') || '',
      data_testid: element.getAttribute('data-testid') || '',
      data_cy: element.getAttribute('data-cy') || '',
      role: element.getAttribute('role') || ''
    });
    const roleOf = (element) => {
      const explicit = element.getAttribute('role');
      if (explicit) return explicit.toLowerCase();
      const tag = element.tagName.toLowerCase();
      if (tag === 'button' || (tag === 'input' && ['button', 'submit'].includes(element.type))) return 'button';
      if (tag === 'a') return 'link';
      return '';
    };
    const accessibleLabel = (element) => {
      const labelledBy = (element.getAttribute('aria-labelledby') || '')
        .split(/\s+/).filter(Boolean)
        .map((id) => document.getElementById(id)?.innerText || '')
        .join(' ');
      const associatedLabels = element.labels
        ? Array.from(element.labels).map((label) => label.innerText || '').join(' ')
        : '';
      return (element.getAttribute('aria-label') || labelledBy || element.title ||
        element.innerText || element.value || associatedLabels || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    };

    const candidates = Array.from(document.querySelectorAll(candidateSelector))
      .filter(visible).slice(0, 60);
    const containerIds = new WeakMap();
    const dialogs = candidates.map((element, index) => {
      containerIds.set(element, index);
      return {
        container_id: index,
        visible: true,
        text: text(element),
        ...identifiers(element)
      };
    });

    const controls = Array.from(document.querySelectorAll(
      'button, a[href], [role="button"], [role="link"], input[type="button"], input[type="submit"]'
    )).filter(visible).slice(0, 160).map((element) => {
      let ancestor = element;
      let containerId = null;
      let contextText = '';
      let contextIdentifiers = [];
      for (let depth = 0; ancestor && ancestor !== document.body && depth < 7; depth += 1, ancestor = ancestor.parentElement) {
        if (containerIds.has(ancestor)) {
          containerId = containerIds.get(ancestor);
          contextText = text(ancestor);
          const attrs = identifiers(ancestor);
          contextIdentifiers = [attrs.id, attrs.class_name, attrs.accessible_name, attrs.title, attrs.data_testid, attrs.data_cy, attrs.role].filter(Boolean);
          break;
        }
        const parentText = text(ancestor);
        if (!contextText && parentText.length <= 1800 && /cookie|consent|privacy/i.test(parentText)) {
          contextText = parentText;
          const attrs = identifiers(ancestor);
          contextIdentifiers = [attrs.id, attrs.class_name, attrs.accessible_name, attrs.title, attrs.data_testid, attrs.data_cy, attrs.role].filter(Boolean);
        }
      }
      return {
        visible: true,
        role: roleOf(element),
        label: accessibleLabel(element),
        text: text(element, 180),
        href: element.tagName.toLowerCase() === 'a' ? element.href : '',
        container_id: containerId,
        context_text: contextText,
        context_identifiers: contextIdentifiers
      };
    }).filter((item) => item.label);

    return { collection_status: 'complete', dialogs, controls };
  }"""
