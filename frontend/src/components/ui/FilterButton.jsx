const FilterButton=({
    label,
    active,
    onClick,
}) => {

    return (
        <button
            onClick={onClick}
            className={`
                gird grid-cols-1
                px-5
                py-1
                rounded-xl
                text-sm
                font-semibold
                border
                transition-all
                duration-500
                cursor-pointer

                ${
                    active
                    ? `
                        bg-baby-green
                        border-emerald
                        text-emerald
                        
                    `
                    : `
                        bg-white
                        border-emerald
                        text-emerald
                    `

                }

            `}
        >
            <span className="whitespace-nowrap">{label}
            
            </span>    
                
        </button>
    )
}

export default FilterButton;