(function () {
  'use strict';

  const WIDGET_SELECTOR = '[data-apply-form-widget]';
  const DEFAULT_TITLE = 'Виджет';

  const FIELD_1_LABEL = 'Поле 1';
  const FIELD_1_PLACEHOLDER = 'Введи текст';
  const FIELD_2_LABEL = 'Поле 2';
  const FIELD_2_PLACEHOLDER = 'Введи текст';

  const MODAL_STYLES = {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483000',
    display: 'grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    padding: '24px',
    overflowY: 'auto'
  };

  const currentScriptUrl = document.currentScript?.src;
  const defaultStylesheetUrl = currentScriptUrl
    ? new URL('widget.css', currentScriptUrl).href
    : new URL('./widget.css', document.baseURI).href;

  let widgetCount = 0;

  function normalizeSize(value) {
    if (!value) return null;
    return /^\d+(\.\d+)?$/.test(value) ? `${value}px` : value;
  }

  function getWidgetSettings(container) {
    return {
      title: container.dataset.title || DEFAULT_TITLE,
      endpoint: container.dataset.endpoint?.trim() || null,
      stylesheetUrl: container.dataset.stylesheet || defaultStylesheetUrl,
      width: normalizeSize(container.dataset.width),
      height: normalizeSize(container.dataset.height)
    };
  }

  function getWidgetMarkup(titleId) {
    return `
      <section class="pnd-apply-form" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
        <header class="pnd-apply-form__header">
          <h2 class="pnd-apply-form__title" id="${titleId}"></h2>
          <button class="pnd-apply-form__close" type="button" aria-label="Закрыть форму"></button>
        </header>

        <form class="pnd-apply-form__form" novalidate>
          <div class="pnd-apply-form__fields">
            <label class="pnd-apply-form__field">
              <span class="pnd-apply-form__label">${FIELD_1_LABEL}</span>
              <input class="pnd-apply-form__input" name="field1" type="text" placeholder="${FIELD_1_PLACEHOLDER}" required>
            </label>

            <label class="pnd-apply-form__field">
              <span class="pnd-apply-form__label">${FIELD_2_LABEL}</span>
              <input class="pnd-apply-form__input" name="field2" type="text" placeholder="${FIELD_2_PLACEHOLDER}" required>
            </label>
          </div>

          <p class="pnd-apply-form__status" aria-live="polite"></p>

          <div class="pnd-apply-form__actions">
            <button class="pnd-apply-form__button pnd-apply-form__button--cancel" type="button">Отменить</button>
            <button class="pnd-apply-form__button pnd-apply-form__button--submit" type="submit">Отправить</button>
          </div>
        </form>
      </section>
    `;
  }

  function createWidgetView(container, stylesheetUrl) {
    const shadowRoot =
      container.shadowRoot || container.attachShadow({ mode: 'open' });
    const titleId = `pnd-apply-form-title-${++widgetCount}`;
    const stylesheet = document.createElement('link');
    const template = document.createElement('template');

    stylesheet.rel = 'stylesheet';
    stylesheet.href = stylesheetUrl;
    template.innerHTML = getWidgetMarkup(titleId);

    shadowRoot.replaceChildren(stylesheet, template.content.cloneNode(true));

    return {
      shadowRoot,
      heading: shadowRoot.querySelector('.pnd-apply-form__title'),
      form: shadowRoot.querySelector('.pnd-apply-form__form'),
      firstInput: shadowRoot.querySelector('.pnd-apply-form__input'),
      closeButton: shadowRoot.querySelector('.pnd-apply-form__close'),
      cancelButton: shadowRoot.querySelector('.pnd-apply-form__button--cancel'),
      submitButton: shadowRoot.querySelector('.pnd-apply-form__button--submit'),
      status: shadowRoot.querySelector('.pnd-apply-form__status')
    };
  }

  function activateModal(container, settings) {
    const previousContainerStyle = container.getAttribute('style');
    const previousBodyOverflow = document.body.style.overflow;

    Object.assign(container.style, MODAL_STYLES);

    if (settings.width) {
      container.style.setProperty('--pnd-apply-form-width', settings.width);
    }

    if (settings.height) {
      container.style.setProperty('--pnd-apply-form-height', settings.height);
    }

    document.body.style.overflow = 'hidden';

    return function restorePage() {
      document.body.style.overflow = previousBodyOverflow;

      if (previousContainerStyle === null) {
        container.removeAttribute('style');
      } else {
        container.setAttribute('style', previousContainerStyle);
      }
    };
  }

  function showStatus(status, message, isError = false) {
    status.textContent = message;
    status.classList.toggle('pnd-apply-form__status--error', isError);
  }

  function clearInputError(input) {
    input.classList.remove('pnd-apply-form__input--invalid');
    input.removeAttribute('aria-invalid');
  }

  function setInputError(input) {
    input.classList.add('pnd-apply-form__input--invalid');
    input.setAttribute('aria-invalid', 'true');
  }

  function clearForm(form, status) {
    form.reset();
    showStatus(status, '');
    form
      .querySelectorAll('.pnd-apply-form__input--invalid')
      .forEach(clearInputError);
  }

  function validateForm(form, status) {
    const requiredInputs = [...form.querySelectorAll('[required]')];
    const invalidInputs = requiredInputs.filter(
      (input) => !input.validity.valid
    );

    requiredInputs.forEach((input) => {
      if (invalidInputs.includes(input)) {
        setInputError(input);
      } else {
        clearInputError(input);
      }
    });

    if (invalidInputs.length === 0) return true;

    showStatus(status, 'Заполни обязательные поля', true);
    invalidInputs[0].focus();

    return false;
  }

  async function submit(endpoint, data) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8'
      },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error(`Ошибка отправки: ${response.status}`);
    }

    return response.json();
  }

  function renderWidget(container) {
    if (container.dataset.initialized === 'true') return;

    const settings = getWidgetSettings(container);

    if (!settings.endpoint) {
      console.error(
        'Виджет формы не инициализирован: укажите обязательный атрибут data-endpoint.'
      );
      return;
    }

    container.dataset.initialized = 'true';

    const view = createWidgetView(container, settings.stylesheetUrl);
    const restorePage = activateModal(container, settings);
    const eventController = new AbortController();
    const eventOptions = { signal: eventController.signal };

    view.heading.textContent = settings.title;

    function closeWidget() {
      eventController.abort();
      view.shadowRoot.replaceChildren();
      restorePage();
      delete container.dataset.initialized;
    }

    function handleInput(event) {
      const input = event.target;

      if (!input.matches('.pnd-apply-form__input')) return;

      if (input.validity.valid) clearInputError(input);
      if (view.form.checkValidity()) showStatus(view.status, '');
    }

    async function handleSubmit(event) {
      event.preventDefault();

      if (!validateForm(view.form, view.status)) return;

      const defaultButtonText = view.submitButton.textContent;
      const formData = Object.fromEntries(new FormData(view.form));

      view.submitButton.disabled = true;
      view.submitButton.textContent = 'Отправка…';
      showStatus(view.status, '');

      try {
        await submit(settings.endpoint, formData);
        view.form.reset();
        showStatus(view.status, 'Данные успешно отправлены');
      } catch (error) {
        console.error('Не удалось отправить форму:', error);
        showStatus(
          view.status,
          'Не удалось отправить данные. Попробуйте ещё раз.',
          true
        );
      } finally {
        view.submitButton.disabled = false;
        view.submitButton.textContent = defaultButtonText;
      }
    }

    view.closeButton.addEventListener('click', closeWidget, eventOptions);
    view.cancelButton.addEventListener(
      'click',
      () => clearForm(view.form, view.status),
      eventOptions
    );
    view.form.addEventListener('input', handleInput, eventOptions);
    view.form.addEventListener('submit', handleSubmit, eventOptions);
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') closeWidget();
      },
      eventOptions
    );

    view.firstInput.focus();
  }

  function initWidgets(root = document) {
    root.querySelectorAll(WIDGET_SELECTOR).forEach(renderWidget);
  }

  window.NmmFeedbackWidget = {
    init: initWidgets
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initWidgets());
  } else {
    initWidgets();
  }
})();
