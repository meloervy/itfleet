const OS_LOGOS = [
    { match: ['windows 11', 'win11', 'win 11'], src: '/images/logos/os/windows-11.png', label: 'Windows 11' },
    { match: ['windows 10', 'win10', 'win 10', 'windows'], src: '/images/logos/os/windows-10.png', label: 'Windows' },
    { match: ['macos', 'mac os', 'os x', 'sequoia', 'sonoma', 'ventura'], src: '/images/logos/os/macos.png', label: 'macOS' },
    { match: ['ubuntu', 'linux', 'debian', 'fedora', 'rhel'], src: '/images/logos/os/ubuntu.png', label: 'Ubuntu' },
    { match: ['chromeos', 'chrome os', 'chromebook'], src: '/images/logos/os/chromeos.png', label: 'ChromeOS' },
    { match: ['ipados', 'ios'], src: '/images/logos/os/ios.png', label: 'iOS' },
    { match: ['android'], src: '/images/logos/os/android.png', label: 'Android' },
];

const VENDOR_LOGOS = [
    { match: ['sk hynix', 'skhynix', 'hynix'], src: '/images/logos/vendors/skhynix.png', label: 'SK hynix' },
    { match: ['qualcomm', 'snapdragon', 'adreno'], src: '/images/logos/vendors/qualcomm.png', label: 'Qualcomm' },
    { match: ['nvidia', 'geforce', 'rtx', 'gtx', 'quadro', 'cuda'], src: '/images/logos/vendors/nvidia.png', label: 'NVIDIA' },
    { match: ['intel', 'xeon', 'core ultra', 'core i', 'celeron', 'iris xe', 'uhd', 'arc '], src: '/images/logos/vendors/intel.png', label: 'Intel' },
    { match: ['amd', 'ryzen', 'threadripper', 'radeon', 'epyc'], src: '/images/logos/vendors/amd.png', label: 'AMD' },
    { match: ['apple', 'macbook', 'imac', 'iphone', 'ipad', 'm1', 'm2', 'm3', 'm4', 'm5'], src: '/images/logos/vendors/apple.png', label: 'Apple' },
    { match: ['gigabyte', 'aorus'], src: '/images/logos/vendors/gigabyte.png', label: 'Gigabyte' },
    { match: ['kingston'], src: '/images/logos/vendors/kingston.png', label: 'Kingston' },
    { match: ['corsair'], src: '/images/logos/vendors/corsair.png', label: 'Corsair' },
    { match: ['samsung', 'galaxy'], src: '/images/logos/vendors/samsung.png', label: 'Samsung' },
    { match: ['crucial', 'micron'], src: '/images/logos/vendors/crucial.png', label: 'Crucial' },
    { match: ['dell', 'optiplex', 'latitude', 'precision', 'xps', 'ultrasharp'], src: '/images/logos/vendors/dell.png', label: 'Dell' },
    { match: ['lenovo', 'thinkpad', 'thinkcentre', 'ideapad', 'thinkstation'], src: '/images/logos/vendors/lenovo.png', label: 'Lenovo' },
    { match: ['hewlett', 'elitebook', 'probook', 'prodesk', 'elitedesk', 'compaq', 'hp'], src: '/images/logos/vendors/hp.png', label: 'HP' },
    { match: ['acer', 'aspire'], src: '/images/logos/vendors/acer.png', label: 'Acer' },
    { match: ['asus', 'asustek', 'zenbook', 'vivobook', 'proart'], src: '/images/logos/vendors/asus.png', label: 'ASUS' },
    { match: ['microsoft', 'surface'], src: '/images/logos/vendors/microsoft.png', label: 'Microsoft' },
    { match: ['google', 'pixel'], src: '/images/logos/vendors/google.png', label: 'Google' },
    { match: ['logitech'], src: '/images/logos/vendors/logitech.png', label: 'Logitech' },
    { match: ['msi', 'micro-star'], src: '/images/logos/vendors/msi.png', label: 'MSI' },
    { match: ['lg electronics', 'lg ', 'ultrawide', 'ultrafine'], src: '/images/logos/vendors/lg.png', label: 'LG' },
];

export function resolveOsLogo(osName) {
    const normalized = String(osName || '').toLowerCase().trim();
    if (!normalized) {
        return { src: null, label: 'OS' };
    }

    const match = OS_LOGOS.find((entry) =>
        entry.match.some((token) => normalized.includes(token))
    );

    if (match) {
        return { src: match.src, label: match.label };
    }

    return { src: null, label: String(osName).trim() };
}

export function resolveVendorLogo(text) {
    const raw = String(text || '').trim();
    const normalized = raw.toLowerCase();
    if (!normalized) {
        return { src: null, label: 'OEM' };
    }

    if (normalized === 'lg') {
        return { src: '/images/logos/vendors/lg.png', label: 'LG' };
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
        return { src: match.src, label: match.label };
    }

    return { src: null, label: raw };
}
