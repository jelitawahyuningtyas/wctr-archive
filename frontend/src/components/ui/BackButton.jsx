import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const BackButton = ({
    to,
    label = "Kembali",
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
            <ArrowLeft size={26} />
            <span>{label}</span>
        
        </Link>
    );
};

export default BackButton;
