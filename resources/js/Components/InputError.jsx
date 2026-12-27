export default function InputError({ message, reserveSpace = false, className = '', ...props }) {
    if (!message && !reserveSpace) {
        return null;
    }

    return (
        <p
            {...props}
            role={message ? 'alert' : undefined}
            className={`text-xs leading-4 text-rose-600 dark:text-rose-400 ${
                reserveSpace ? 'min-h-4' : ''
            } ${className}`}
        >
            {message || '\u00A0'}
        </p>
    );
}
