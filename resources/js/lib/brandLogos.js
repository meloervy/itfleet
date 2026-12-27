const OS_LOGOS = [
    { match: ['windows 11', 'win11', 'win 11'], src: '/images/logos/os/windows-11.png', label: 'Windows 11', width: 330, height: 330 },
    { match: ['windows 10', 'win10', 'win 10', 'windows'], src: '/images/logos/os/windows-10.png', label: 'Windows', width: 330, height: 330 },
    { match: ['macos', 'mac os', 'os x', 'sequoia', 'sonoma', 'ventura'], src: '/images/logos/os/macos.png', label: 'macOS', width: 330, height: 328 },
    { match: ['ubuntu', 'linux', 'debian', 'fedora', 'rhel'], src: '/images/logos/os/ubuntu.png', label: 'Ubuntu', width: 330, height: 330 },
    { match: ['chromeos', 'chrome os', 'chromebook'], src: '/images/logos/os/chromeos.png', label: 'ChromeOS', width: 330, height: 330 },
    { match: ['ipados', 'ios'], src: '/images/logos/os/ios.png', label: 'iOS', width: 330, height: 330 },
    { match: ['android'], src: '/images/logos/os/android.png', label: 'Android', width: 330, height: 388 },
];

const VENDOR_LOGOS = [
    { match: ['sk hynix', 'skhynix', 'hynix'], src: '/images/logos/vendors/skhynix.png', label: 'SK hynix', width: 256, height: 75 },
    { match: ['qualcomm', 'snapdragon', 'adreno'], src: '/images/logos/vendors/qualcomm.png', label: 'Qualcomm', width: 330, height: 61 },
    { match: ['nvidia', 'geforce', 'rtx', 'gtx', 'quadro', 'cuda'], src: '/images/logos/vendors/nvidia.png', label: 'NVIDIA', width: 330, height: 62 },
    { match: ['intel', 'xeon', 'core ultra', 'core i', 'celeron', 'iris xe', 'uhd', 'arc '], src: '/images/logos/vendors/intel.png', label: 'Intel', width: 330, height: 129 },
    { match: ['amd', 'ryzen', 'threadripper', 'radeon', 'epyc'], src: '/images/logos/vendors/amd.png', label: 'AMD', width: 330, height: 79 },
    { match: ['apple', 'macbook', 'imac', 'iphone', 'ipad', 'm1', 'm2', 'm3', 'm4', 'm5'], src: '/images/logos/vendors/apple.png', label: 'Apple', width: 330, height: 406 },
    { match: ['gigabyte', 'aorus'], src: '/images/logos/vendors/gigabyte.png', label: 'Gigabyte', width: 330, height: 43 },
    { match: ['kingston'], src: '/images/logos/vendors/kingston.png', label: 'Kingston', width: 330, height: 67 },
    { match: ['corsair'], src: '/images/logos/vendors/corsair.png', label: 'Corsair', width: 330, height: 85 },
    { match: ['samsung', 'galaxy'], src: '/images/logos/vendors/samsung.png', label: 'Samsung', width: 330, height: 110 },
    { match: ['crucial', 'micron'], src: '/images/logos/vendors/crucial.png', label: 'Crucial', width: 205, height: 65 },
    { match: ['dell', 'optiplex', 'latitude', 'precision', 'xps', 'ultrasharp'], src: '/images/logos/vendors/dell.png', label: 'Dell', width: 330, height: 330 },
    { match: ['lenovo', 'thinkpad', 'thinkcentre', 'ideapad', 'thinkstation'], src: '/images/logos/vendors/lenovo.png', label: 'Lenovo', width: 330, height: 70 },
    { match: ['hewlett', 'elitebook', 'probook', 'prodesk', 'elitedesk', 'compaq', 'hp'], src: '/images/logos/vendors/hp.png', label: 'HP', width: 330, height: 330 },
    { match: ['acer', 'aspire'], src: '/images/logos/vendors/acer.png', label: 'Acer', width: 330, height: 80 },
    { match: ['asus', 'asustek', 'zenbook', 'vivobook', 'proart'], src: '/images/logos/vendors/asus.png', label: 'ASUS', width: 330, height: 71 },
    { match: ['microsoft', 'surface'], src: '/images/logos/vendors/microsoft.png', label: 'Microsoft', width: 330, height: 330 },
    { match: ['google', 'pixel'], src: '/images/logos/vendors/google.png', label: 'Google', width: 330, height: 112 },
    { match: ['logitech'], src: '/images/logos/vendors/logitech.png', label: 'Logitech', width: 330, height: 101 },
    { match: ['msi', 'micro-star'], src: '/images/logos/vendors/msi.png', label: 'MSI', width: 132, height: 65 },
    { match: ['lg electronics', 'lg ', 'ultrawide', 'ultrafine'], src: '/images/logos/vendors/lg.png', label: 'LG', width: 330, height: 152 },
];

const LOGO_DIMENSIONS_BY_SRC = Object.fromEntries(
    [...OS_LOGOS, ...VENDOR_LOGOS].map((entry) => [
        entry.src,
        { width: entry.width, height: entry.height },
    ])
);

export function getLogoDimensions(src) {
    return src ? LOGO_DIMENSIONS_BY_SRC[src] || null : null;
}

export function resolveOsLogo(osName) {
    const normalized = String(osName || '').toLowerCase().trim();
    if (!normalized) {
        return { src: null, label: 'OS', width: null, height: null };
    }

    const match = OS_LOGOS.find((entry) =>
        entry.match.some((token) => normalized.includes(token))
    );

    if (match) {
        return { src: match.src, label: match.label, width: match.width, height: match.height };
    }

    return { src: null, label: String(osName).trim(), width: null, height: null };
}

export function resolveVendorLogo(text) {
    const raw = String(text || '').trim();
    const normalized = raw.toLowerCase();
    if (!normalized) {
        return { src: null, label: 'OEM', width: null, height: null };
    }

    if (normalized === 'lg') {
        return { src: '/images/logos/vendors/lg.png', label: 'LG', width: 330, height: 152 };
    }

    const padded = ` ${normalized} `;
    const match = VENDOR_LOGOS.find((entry) =>
        entry.match.some((token) => {
            if (token === 'hp') {
                return /\bhp\b/.test(normalized);
            }
            if (token === 'msi') {
                return /\bmsi\b/.test(normalized);
            }
            if (token === 'lg ') {
                return padded.includes(' lg ');
            }
            if (['m1', 'm2', 'm3', 'm4', 'm5'].includes(token)) {
                return new RegExp(`\\b${token}\\b`).test(normalized);
            }
            return normalized.includes(token);
        })
    );

    if (match) {
        return { src: match.src, label: match.label, width: match.width, height: match.height };
    }

    return { src: null, label: raw, width: null, height: null };
}
