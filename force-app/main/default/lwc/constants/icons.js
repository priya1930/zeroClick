const weatherIcons = {
    sun: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" 
             stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="4"/>
            <line x1="12" y1="2" x2="12" y2="6"/>
            <line x1="12" y1="18" x2="12" y2="22"/>
            <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/>
            <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/>
            <line x1="2" y1="12" x2="6" y2="12"/>
            <line x1="18" y1="12" x2="22" y2="12"/>
            <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/>
            <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/>
        </svg>
    `,

    cloud: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 17a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
        </svg>
    `,

    rain: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <line x1="8" y1="20" x2="8" y2="22"/>
            <line x1="12" y1="20" x2="12" y2="22"/>
            <line x1="16" y1="20" x2="16" y2="22"/>
        </svg>
    `,

    storm: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <polyline points="13 11 9 17 12 17 11 21"/>
        </svg>
    `,

    snow: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <path d="M10 20l1-1m3-3l1-1m0 4l-1-1m-3-3l-1-1"/>
        </svg>
    `,

    wind: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 8h12a3 3 0 1 0-3-3"/>
            <path d="M2 16h17a3 3 0 1 1-3 3"/>
        </svg>
    `,

    fog: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <line x1="3" y1="19" x2="21" y2="19"/>
            <line x1="3" y1="22" x2="21" y2="22"/>
        </svg>
    `,

    night: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>
        </svg>
    `,

    partlyCloudy: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <circle cx="17" cy="7" r="3"/>
            <path d="M5 17a5 5 0 0 1 0-10 7 7 0 0 1 10 2"/>
        </svg>
    `,

    heavyRain: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 16a5 5 0 0 1 0-10 7 7 0 0 1 14 1h1a4 4 0 0 1 0 8h-15z"/>
            <line x1="7" y1="18" x2="7" y2="23"/>
            <line x1="11" y1="18" x2="11" y2="23"/>
            <line x1="15" y1="18" x2="15" y2="23"/>
        </svg>
    `,

    hot: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a4 4 0 0 1 4 4v6a4 4 0 1 1-8 0V6a4 4 0 0 1 4-4z"/>
        </svg>
    `,

    cold: `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="2" x2="12" y2="22"/>
            <line x1="8" y1="6" x2="12" y2="10"/>
            <line x1="12" y1="10" x2="16" y2="6"/>
            <line x1="8" y1="14" x2="12" y2="18"/>
            <line x1="12" y1="18" x2="16" y2="14"/>
        </svg>
    `
};