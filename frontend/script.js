document.addEventListener('DOMContentLoaded', () =>{

  const API_BASE_URL =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'? 'http://localhost:3000': '';

  // 1. Mobile / Tablet Menu Toggle
  const menuToggle = document.getElementById('menuToggle');
  const navLinks = document.getElementById('navLinks');
  const navbar = document.getElementById('mainNavbar');

  menuToggle.addEventListener('click', (event) => {
    event.stopPropagation();
    navLinks.classList.toggle('open');
  });

  // Close dropdown if user clicks outside
  document.addEventListener('click', (event) => {
    if (!navbar.contains(event.target)) {
      navLinks.classList.remove('open');
    }
  });

  // 2. Active Link Highlighting on Click
  const links = document.querySelectorAll('.nav-link');
  links.forEach((link) => {
    link.addEventListener('click', () => {
      links.forEach((item) => item.classList.remove('active'));
      link.classList.add('active');
      navLinks.classList.remove('open');
    });
  });

  // Update navbar background & active link on scroll
  const homeSection = document.getElementById('home');
  const aboutSection = document.getElementById('about');

  window.addEventListener('scroll', () => {
    if (window.scrollY > 40) {
      navbar.classList.add('scrolled');
    } else {
      navbar.classList.remove('scrolled');
    }

    if (aboutSection && homeSection) {
      const scrollPos = window.scrollY + window.innerHeight * 0.35;
      if (scrollPos >= aboutSection.offsetTop) {
        links.forEach((item) => {
          item.classList.toggle('active', item.getAttribute('href') === '#about');
        });
      } else {
        links.forEach((item) => {
          item.classList.toggle('active', item.getAttribute('href') === '#home');
        });
      }
    }
  });

  // 3. Auto-Transitioning Home Features Every few Seconds (Same Background Image)
  const features = ['STRATEGY', 'INNOVATION', 'SOLUTIONS'];
  const TRANSITION_INTERVAL_MS = 10000;
  const FADE_DURATION_MS = 550;

  let currentIndex = 0;
  let fadeTimeout = null;
  let autoCycleInterval = null;

  const heroTitle = document.getElementById('heroTitle');
  const nextSlideBtn = document.getElementById('nextSlideBtn');

  function showFeature(nextIndex) {
    currentIndex = nextIndex % features.length;
    clearTimeout(fadeTimeout);

    heroTitle.classList.add('is-fading');

    fadeTimeout = setTimeout(() => {
      heroTitle.textContent = features[currentIndex];
      heroTitle.classList.remove('is-fading');
    }, FADE_DURATION_MS);
  }

  function startAutoCycle() {
    clearInterval(autoCycleInterval);
    autoCycleInterval = setInterval(() => {
      showFeature(currentIndex + 1);
    }, TRANSITION_INTERVAL_MS);
  }

  if (nextSlideBtn && heroTitle) {
    nextSlideBtn.addEventListener('click', () => {
      showFeature(currentIndex + 1);
      startAutoCycle();
    });
    startAutoCycle();
  }

  // 4. Request Service Modal & Form Handling
  const serviceModalBackdrop = document.getElementById('serviceModalBackdrop');
  const closeServiceModalBtn = document.getElementById('closeServiceModalBtn');
  const cancelServiceModalBtn = document.getElementById('cancelServiceModalBtn');
  const requestServiceForm = document.getElementById('requestServiceForm');
  const selectedServiceInput = document.getElementById('selectedServiceInput');
  const clientNameInput = document.getElementById('clientNameInput');
  const clientEmailInput = document.getElementById('clientEmailInput');
  const clientPhoneInput = document.getElementById('clientPhoneInput');
  const serviceFormStatus = document.getElementById('serviceFormStatus');
  const requestButtons = document.querySelectorAll('.request-service-btn');
  const requestFormStatus = document.getElementById('requestFormStatus');

  function openServiceModal(serviceName) {
    if (!serviceModalBackdrop) return;
    selectedServiceInput.value = serviceName;
    serviceFormStatus.textContent = '';
    serviceFormStatus.className = 'form-status-msg';
    serviceModalBackdrop.classList.add('open');
    serviceModalBackdrop.setAttribute('aria-hidden', 'false');
    clientNameInput.focus();
  }

  function closeServiceModal() {
    if (!serviceModalBackdrop) return;
    serviceModalBackdrop.classList.remove('open');
    serviceModalBackdrop.setAttribute('aria-hidden', 'true');
    requestServiceForm.reset();
  }

  requestButtons.forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      const card = btn.closest('.service-card');
      const serviceName =
        (card && card.getAttribute('data-service')) ||
        (card && card.querySelector('.service-name')?.textContent.trim()) ||
        'General Service';
      openServiceModal(serviceName);
    });
  });

  if (closeServiceModalBtn) {
    closeServiceModalBtn.addEventListener('click', closeServiceModal);
  }

  if (cancelServiceModalBtn) {
    cancelServiceModalBtn.addEventListener('click', closeServiceModal);
  }

  if (serviceModalBackdrop) {
    serviceModalBackdrop.addEventListener('click', (event) => {
      if (event.target === serviceModalBackdrop) {
        closeServiceModal();
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && serviceModalBackdrop?.classList.contains('open')) {
      closeServiceModal();
    }
  });

  if (requestServiceForm) {
    requestServiceForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      const payload = {
        service: selectedServiceInput.value.trim(),
        name: clientNameInput.value.trim(),
        email: clientEmailInput.value.trim(),
        phone: clientPhoneInput.value.trim(),
        requestedAt: new Date().toISOString()
      };

      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!payload.name) {
        serviceFormStatus.textContent = 'Please enter your full name.';
        serviceFormStatus.className = 'form-status-msg error';
        clientNameInput.focus();
        return;
      }

      if (!emailPattern.test(payload.email)) {
        serviceFormStatus.textContent = 'Please enter a valid email address.';
        serviceFormStatus.className = 'form-status-msg error';
        clientEmailInput.focus();
        return;
      }

      if (!payload.phone || payload.phone.length < 7) {
        serviceFormStatus.textContent = 'Please enter a valid phone number.';
        serviceFormStatus.className = 'form-status-msg error';
        clientPhoneInput.focus();
        return;
      }

      serviceFormStatus.textContent = 'Submitting request & sending intake form...';
      serviceFormStatus.className = 'form-status-msg';

      try {
        const response = await fetch(`${API_BASE_URL}/api/service-requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Could not submit service request.');
        }

        serviceFormStatus.textContent = result.emailSent
          ? 'Thank you! Your request is saved and your intake form has been emailed to you.'
          : (result.message || 'Thank you! Your service request has been submitted.');
        serviceFormStatus.className = 'form-status-msg success';

        const selectedService = payload.service;
        requestServiceForm.reset();
        selectedServiceInput.value = selectedService;
      } catch (err) {
        serviceFormStatus.textContent =
          err.message || 'Could not submit service request.';
        serviceFormStatus.className = 'form-status-msg error';
      }
    });
  }

  // 5. Contact Us Form Handling
  const contactUsForm = document.getElementById('contactUsForm');
  const contactNameInput = document.getElementById('contactNameInput');
  const contactEmailInput = document.getElementById('contactEmailInput');
  const contactSubjectInput = document.getElementById('contactSubjectInput');
  const contactMessageInput = document.getElementById('contactMessageInput');
  const contactFormStatus = document.getElementById('contactFormStatus');

  if (contactUsForm) {
    contactUsForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      const contactPayload = {
        name: contactNameInput.value.trim(),
        email: contactEmailInput.value.trim(),
        subject: contactSubjectInput.value.trim() || 'General Inquiry',
        message: contactMessageInput.value.trim(),
        submittedAt: new Date().toISOString()
      };

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!contactPayload.name) {
        contactFormStatus.textContent = 'Please enter your name.';
        contactFormStatus.className = 'form-status-msg error';
        contactNameInput.focus();
        return;
      }

      if (!emailRegex.test(contactPayload.email)) {
        contactFormStatus.textContent = 'Please enter a valid email address.';
        contactFormStatus.className = 'form-status-msg error';
        contactEmailInput.focus();
        return;
      }

      if (!contactPayload.message) {
        contactFormStatus.textContent = 'Please write a brief message before sending.';
        contactFormStatus.className = 'form-status-msg error';
        contactMessageInput.focus();
        return;
      }

      contactFormStatus.textContent = 'Sending message...';
      contactFormStatus.className = 'form-status-msg';

      try {
        const response = await fetch(`${API_BASE_URL}/api/contact-messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(contactPayload)
        });
        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Could not send message.');
        }

        contactFormStatus.textContent = 'Thank you! Your message has been received and we will respond soon.';
        contactFormStatus.className = 'form-status-msg success';
        contactUsForm.reset();
      } catch (err) {
        contactFormStatus.textContent = err.message || 'Server error. Please try again.';
        contactFormStatus.className = 'form-status-msg error';
      }
    });
  }
});