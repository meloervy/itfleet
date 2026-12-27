import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export default forwardRef(function FloatingInput(
    {
        id,
        label,
        type = 'text',
        value = '',
        className = '',
        isFocused = false,
        error = false,
        endAdornment = null,
        ...props
    },
    ref,
) {
    const localRef = useRef(null);

    useImperativeHandle(ref, () => ({
        focus: () => localRef.current?.focus(),
    }));

    useEffect(() => {
        if (isFocused) {
            localRef.current?.focus();
        }
    }, [isFocused]);

    const hasValue = String(value ?? '').length > 0;

    return (
        <div className="relative">
            <input
                {...props}
                id={id}
                ref={localRef}
                type={type}
                value={value}
                autoFocus={isFocused}
                placeholder=" "
                aria-invalid={error ? 'true' : undefined}
                className={`peer w-full rounded-sm border bg-transparent px-3.5 py-3 text-base sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus-visible:ring-1 transition-colors ${
                    endAdornment ? 'pr-10' : ''
                } ${
                    error
                        ? 'border-rose-500 focus:border-rose-500 focus-visible:ring-rose-500'
                        : 'border-zinc-300 dark:border-zinc-700 focus:border-[#0e87cc] focus-visible:ring-[#0e87cc]'
                } ${className}`}
            />
            <label
                htmlFor={id}
                className={`pointer-events-none absolute left-2.5 top-1/2 origin-left px-1 bg-white dark:bg-zinc-900 text-sm leading-none transition-[transform,color] duration-150 ease-out ${
                    hasValue
                        ? '-translate-y-[1.95rem] scale-[0.785] font-medium'
                        : '-translate-y-1/2 scale-100 peer-focus:-translate-y-[1.95rem] peer-focus:scale-[0.785] peer-focus:font-medium peer-[:not(:placeholder-shown)]:-translate-y-[1.95rem] peer-[:not(:placeholder-shown)]:scale-[0.785] peer-[:not(:placeholder-shown)]:font-medium peer-[:-webkit-autofill]:-translate-y-[1.95rem] peer-[:-webkit-autofill]:scale-[0.785] peer-[:-webkit-autofill]:font-medium'
                } ${
                    error
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-zinc-500 dark:text-zinc-400 peer-focus:text-[#0b71ac] dark:peer-focus:text-[#4eb2ec]'
                }`}
            >
                {label}
            </label>
            {endAdornment}
        </div>
    );
});
