export default function PrimaryButton({
    className = '',
    disabled,
    children,
    ...props
}) {
    return (
        <button
            {...props}
            className={`inline-flex items-center justify-center gap-1.5 rounded-sm border border-[#0b71ac] bg-[#0b71ac] px-3.5 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#095d8e] hover:border-[#095d8e] active:bg-[#074b73] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e87cc] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
            disabled={disabled}
        >
            {children}
        </button>
    );
}
