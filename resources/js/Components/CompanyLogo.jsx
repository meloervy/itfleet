const COMPANY_LOGOS = {
    small: {
        src: '/images/companies/northpoint-capital.jpg',
        alt: 'NorthPoint Capital Corp.',
        width: 871,
        height: 277,
    },
    medium: {
        src: '/images/companies/crescent-global.jpg',
        alt: 'Crescent Global Holdings, Inc.',
        width: 1584,
        height: 366,
    },
};

const SIZE_CLASSES = {
    sm: 'h-4 max-w-[96px]',
    md: 'h-6 max-w-[140px]',
};

export default function CompanyLogo({ preset, size = 'md', className = '' }) {
    const logo = COMPANY_LOGOS[preset] || COMPANY_LOGOS.small;
    const imgSize = SIZE_CLASSES[size] || SIZE_CLASSES.md;

    return (
        <span
            className={`inline-flex items-center justify-center shrink-0 dark:rounded-sm dark:bg-white dark:border dark:border-zinc-700 ${
                size === 'sm' ? 'dark:px-1.5 dark:py-0.5' : 'dark:px-2 dark:py-1'
            } ${className}`}
        >
            <img
                src={logo.src}
                alt={logo.alt}
                width={logo.width}
                height={logo.height}
                decoding="async"
                className={`${imgSize} w-auto object-contain mix-blend-multiply dark:mix-blend-normal`}
            />
        </span>
    );
}
