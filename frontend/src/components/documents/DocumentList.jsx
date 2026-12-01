//list dokumen arsip yang ditampilkan dipage atau keseluruhan dari documentcard

import DocumentCard from "../cards/DocumentCard";

const DocumentList = ({
    documents = [],
    onView,
    onEdit,
    onDelete,
    emptyMessage = "Belum ada arsip untuk ditampilkan.",    //ini darimana
    className = "",
}) => {
    const documentItems = Array.isArray(documents) ? documents : [];

    if (documentItems.length === 0) {
        return (
            <p
                role="status" //maksudnya apa deh
                className="py-8 text-center text-base text-dark-grey-green"
            >
                {emptyMessage}
            </p>
        );
    }

    return (
        <ul
            aria-label="Daftar arsip"
            className={`m-0 flex list-none flex-col gap-4 p-0 sm:gap-5 ${className}`.trim()}
        >
            {documentItems.map((document) => (
                <li key={document.id}>
                    <DocumentCard
                        document={document}
                        onView={onView}
                        onEdit={onEdit}
                        onDelete={onDelete}
                    />
                </li>
            ))}
        </ul>
    );
};

export default DocumentList;
