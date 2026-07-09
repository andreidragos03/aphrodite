// Mobile Navigation Toggle
document.addEventListener('DOMContentLoaded', function() {
    const navToggle = document.querySelector('.nav-toggle');
    const navMenu = document.querySelector('.nav-menu');
    const navLinks = document.querySelectorAll('.nav-menu a');

    // Toggle mobile menu
    navToggle.addEventListener('click', function() {
        navMenu.classList.toggle('active');
        navToggle.classList.toggle('active');
    });

    // Close mobile menu when clicking on a link
    navLinks.forEach(link => {
        link.addEventListener('click', function() {
            navMenu.classList.remove('active');
            navToggle.classList.remove('active');
        });
    });

    // Close mobile menu when clicking outside
    document.addEventListener('click', function(e) {
        if (!navToggle.contains(e.target) && !navMenu.contains(e.target)) {
            navMenu.classList.remove('active');
            navToggle.classList.remove('active');
        }
    });

    // Navbar scroll effect
    window.addEventListener('scroll', function() {
        const navbar = document.querySelector('.navbar');
        if (window.scrollY > 50) {
            navbar.style.background = 'rgba(255, 255, 255, 0.98)';
            navbar.style.boxShadow = '0 2px 20px rgba(0, 0, 0, 0.1)';
        } else {
            navbar.style.background = 'rgba(255, 255, 255, 0.95)';
            navbar.style.boxShadow = 'none';
        }
    });

    // Smooth scrolling for anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                const offsetTop = target.offsetTop - 70; // Account for fixed navbar
                window.scrollTo({
                    top: offsetTop,
                    behavior: 'smooth'
                });
            }
        });
    });

    // Active menu item based on scroll position
    function updateActiveMenuItem() {
        const sections = document.querySelectorAll('section[id]');
        const navLinks = document.querySelectorAll('.nav-menu a[href^="#"]');
        
        let currentSection = '';
        const scrollPos = window.scrollY + 100; // Offset for navbar height
        
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.offsetHeight;
            
            if (scrollPos >= sectionTop && scrollPos < sectionTop + sectionHeight) {
                currentSection = section.getAttribute('id');
            }
        });
        
        // If at the very top of the page, highlight home
        if (window.scrollY < 100) {
            currentSection = 'home';
        }
        
        // Update active nav link
        navLinks.forEach(link => {
            link.classList.remove('active');
            const href = link.getAttribute('href').substring(1); // Remove #
            if (href === currentSection) {
                link.classList.add('active');
            }
        });
    }

    // Update active menu item on scroll
    window.addEventListener('scroll', updateActiveMenuItem);
    
    // Set initial active menu item
    updateActiveMenuItem();

    // Set current year in footer
    function setCurrentYear() {
        const currentYear = new Date().getFullYear();
        const yearElement = document.getElementById('current-year');
        if (yearElement) {
            yearElement.textContent = currentYear;
        }
    }

    // Initialize current year
    setCurrentYear();

    // Intersection Observer for scroll animations
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };

    const observer = new IntersectionObserver(function(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
            }
        });
    }, observerOptions);

    // Observe elements for animation
    const animateElements = document.querySelectorAll('.feature-card, .pricing-card, .screenshot-mockup');
    animateElements.forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
        observer.observe(el);
    });

    // Initialize EmailJS
    emailjs.init({
        publicKey: "dY9d4b551PfeGpfmk", // Cheia ta publică din EmailJS - verifică că e corectă
    });

    // Contact form handling with EmailJS
    const contactForm = document.querySelector('.contact-form');
    if (contactForm) {
        contactForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            // Show loading state
            const submitBtn = this.querySelector('button[type="submit"]');
            const originalText = submitBtn.innerHTML;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Se trimite...';
            submitBtn.disabled = true;

            // Send email using EmailJS - Service ID și Template ID exacte din dashboard  
            emailjs.sendForm('service_ltj8rkn', 'template_akzkpvc', this)
                .then(() => {
                    // Success
                    this.reset();
                    
                    // Show success message
                    submitBtn.innerHTML = '<i class="fas fa-check"></i> Trimis cu succes!';
                    submitBtn.style.background = '#28a745';
                    
                    // Reset button after 3 seconds
                    setTimeout(() => {
                        submitBtn.innerHTML = originalText;
                        submitBtn.disabled = false;
                        submitBtn.style.background = '';
                    }, 3000);
                    
                    // Show success notification
                    showNotification('Mesajul a fost trimis cu succes! Vă vom contacta în curând.', 'success');
                }, (error) => {
                    // Error
                    
                    // Show error message
                    submitBtn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Eroare la trimitere';
                    submitBtn.style.background = '#dc3545';
                    
                    // Reset button after 3 seconds
                    setTimeout(() => {
                        submitBtn.innerHTML = originalText;
                        submitBtn.disabled = false;
                        submitBtn.style.background = '';
                    }, 3000);
                    
                    // Show error notification
                    showNotification('A apărut o eroare la trimiterea mesajului. Te rugăm să încerci din nou.', 'error');
                });
        });
    }

    // Pricing card hover effects
    const pricingCards = document.querySelectorAll('.pricing-card');
    pricingCards.forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-15px) scale(1.02)';
        });

        card.addEventListener('mouseleave', function() {
            if (this.classList.contains('popular')) {
                this.style.transform = 'scale(1.05)';
            } else {
                this.style.transform = 'translateY(0) scale(1)';
            }
        });
    });

    // Scroll to Top Button functionality
    const scrollToTopBtn = document.getElementById('scrollToTop');
    if (scrollToTopBtn) {
        // Show/hide button based on scroll position
        function toggleScrollToTopButton() {
            if (window.scrollY > 300) {
                scrollToTopBtn.classList.add('show');
            } else {
                scrollToTopBtn.classList.remove('show');
            }
        }

        // Scroll to top smoothly when button is clicked
        scrollToTopBtn.addEventListener('click', function() {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });

        // Listen for scroll events with throttling for better performance
        window.addEventListener('scroll', throttle(toggleScrollToTopButton, 100));
        
        // Initial check on page load
        toggleScrollToTopButton();
    }

    // Animated counters for stats
    function animateCounters() {
        const counters = document.querySelectorAll('.preview-number');
        counters.forEach(counter => {
            const target = parseInt(counter.textContent.replace(/[^\d]/g, ''));
            const duration = 2000;
            const increment = target / (duration / 16);
            let current = 0;

            const updateCounter = () => {
                if (current < target) {
                    current += increment;
                    if (counter.textContent.includes('lei')) {
                        counter.textContent = Math.floor(current).toLocaleString('ro-RO') + ' lei';
                    } else {
                        counter.textContent = Math.floor(current);
                    }
                    requestAnimationFrame(updateCounter);
                } else {
                    if (counter.textContent.includes('lei')) {
                        counter.textContent = target.toLocaleString('ro-RO') + ' lei';
                    } else {
                        counter.textContent = target;
                    }
                }
            };

            updateCounter();
        });
    }

    // Trigger counter animation when home section is visible
    const homeObserver = new IntersectionObserver(function(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                animateCounters();
                homeObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.5 });

    const homeSection = document.querySelector('.home');
    if (homeSection) {
        homeObserver.observe(homeSection);
    }

    // Chart animation
    function animateCharts() {
        const bars = document.querySelectorAll('.bar');
        bars.forEach((bar, index) => {
            setTimeout(() => {
                bar.style.animation = `barGrow 1s ease-out forwards`;
            }, index * 100);
        });
    }

    // Trigger chart animation when screenshots section is visible
    const screenshotsObserver = new IntersectionObserver(function(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                animateCharts();
                screenshotsObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.3 });

    const screenshotsSection = document.querySelector('.screenshots');
    if (screenshotsSection) {
        screenshotsObserver.observe(screenshotsSection);
    }

    // Parallax effect for home background
    window.addEventListener('scroll', function() {
        const scrolled = window.pageYOffset;
        const home = document.querySelector('.home');
        if (home) {
            const rate = scrolled * -0.15;
            home.style.transform = `translateY(${rate}px)`;
        }
    });

    // Feature card stagger animation
    const featureObserver = new IntersectionObserver(function(entries) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const cards = entry.target.querySelectorAll('.feature-card');
                cards.forEach((card, index) => {
                    setTimeout(() => {
                        card.style.opacity = '1';
                        card.style.transform = 'translateY(0)';
                    }, index * 200);
                });
                featureObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.2 });

    const featuresSection = document.querySelector('.features');
    if (featuresSection) {
        featureObserver.observe(featuresSection);
    }

    // Typing effect for title lines
    function typeWriter(element, text, speed = 100, callback = null) {
        let i = 0;
        element.innerHTML = '';
        element.style.opacity = '1';
        
        function type() {
            if (i < text.length) {
                element.innerHTML += text.charAt(i);
                i++;
                setTimeout(type, speed);
            } else if (callback) {
                setTimeout(callback, 200); // Delay before next animation - redus
            }
        }
        
        type();
    }

    // Special typing effect for gradient text
    function typeWriterGradient(element, text, speed = 100, callback = null) {
        let i = 0;
        const gradientSpan = element.querySelector('.gradient-text');
        if (gradientSpan) {
            gradientSpan.innerHTML = '';
        }
        element.style.opacity = '1';
        
        function type() {
            if (i < text.length) {
                if (gradientSpan) {
                    gradientSpan.innerHTML += text.charAt(i);
                } else {
                    element.innerHTML += text.charAt(i);
                }
                i++;
                setTimeout(type, speed);
            } else if (callback) {
                setTimeout(callback, 200); // Delay before next animation - redus
            }
        }
        
        type();
    }

    // Initialize typing effect with staggered delays
    setTimeout(() => {
        const homeTitle = document.querySelector('.home-title');
        
        if (homeTitle) {
            // Title animation (with gradient) - viteza mărită
            typeWriterGradient(homeTitle, 'Soluția software pentru saloane și frizerii', 40);
        }
    }, 500);
});

// Utility function for notifications
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    
    let icon = 'fa-info-circle';
    let bgColor = '#007bff';
    
    if (type === 'success') {
        icon = 'fa-check-circle';
        bgColor = '#28a745';
    } else if (type === 'error') {
        icon = 'fa-exclamation-triangle';
        bgColor = '#dc3545';
    }
    
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas ${icon}"></i>
            <span>${message}</span>
        </div>
    `;
    
    // Add notification styles
    notification.style.cssText = `
        position: fixed;
        top: 90px;
        right: 20px;
        background: ${bgColor};
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 8px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
        z-index: 10000;
        transform: translateX(400px);
        transition: transform 0.3s ease;
        max-width: 400px;
        font-size: 0.9rem;
    `;
    
    // Mobile responsive styles
    if (window.innerWidth <= 768) {
        notification.style.cssText += `
            top: 80px;
            right: 10px;
            left: 10px;
            max-width: none;
            width: calc(100% - 20px);
            padding: 0.8rem 1rem;
            font-size: 0.85rem;
            transform: translateY(-100px);
            transition: transform 0.3s ease;
        `;
    }
    
    document.body.appendChild(notification);
    
    // Show notification
    setTimeout(() => {
        if (window.innerWidth <= 768) {
            notification.style.transform = 'translateY(0)';
        } else {
            notification.style.transform = 'translateX(0)';
        }
    }, 100);
    
    // Hide notification after 5 seconds
    setTimeout(() => {
        if (window.innerWidth <= 768) {
            notification.style.transform = 'translateY(-100px)';
        } else {
            notification.style.transform = 'translateX(400px)';
        }
        setTimeout(() => {
            if (document.body.contains(notification)) {
                document.body.removeChild(notification);
            }
        }, 300);
    }, 5000);
}

// Lazy loading for images (if any are added later)
if ('IntersectionObserver' in window) {
    const imageObserver = new IntersectionObserver(function(entries, observer) {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const img = entry.target;
                img.src = img.dataset.src;
                img.classList.remove('lazy');
                imageObserver.unobserve(img);
            }
        });
    });

    document.querySelectorAll('img[data-src]').forEach(img => {
        imageObserver.observe(img);
    });
}

// Preloader (optional)
window.addEventListener('load', function() {
    const preloader = document.getElementById('preloader');
    if (preloader) {
        preloader.style.opacity = '0';
        setTimeout(() => {
            preloader.style.display = 'none';
        }, 500);
    }
});

// Performance optimization - throttle scroll events
function throttle(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Apply throttling to scroll events
const throttledScrollHandler = throttle(function() {
    // Any scroll-related functionality
}, 16); // ~60fps

window.addEventListener('scroll', throttledScrollHandler); 