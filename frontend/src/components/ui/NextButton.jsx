import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const NextButton = ({
    to,
    label = "Selengkapnya",
    className = "",
}) => {
    return (
        <Link
            to={to}
            className={`
                inline-flex 
                items-center gap-1 
                text-emerald
                hover:underline
                ${className}`}
        >
            <span>{label}</span>
            <ArrowRight size={26} />
        
        </Link>
    );
};

export default NextButton;
