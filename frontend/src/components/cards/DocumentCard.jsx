import {
    FileText,
    FileSearch,
    SquarePen,
    Trash,
    UserRound,
} from "lucide-react";

import Button from "../ui/Button";
import { formatPublishedDate } from "../../utils/formatPublishedDate";

const DocumentCard = ({document, onView, onEdit, onDelete}) => {
    const title = document.title || document.jobName || "Tanpa Judul";
    const documentType = document.documentType || "Jenis dokumen belum tersedia"; //ini untuk apa ya jenis belum tersedia
    const uploaderTeam =
        document.uploader?.team || document.uploaderTeam || document.team || "Tim belum tersedia";
    const publishedAt = document.published_at || document.publishedAt;
    
    return (
        <article className="
            grid
            w-full
            grid-cols-[minmax(0,1fr)_auto]
            items-center
            gap-3
            rounded-lg
            border-b
            border-baby-grey
            bg-white
            px-4
            py-4
            shadow-sm sm:px-6">
            <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-medium text-black sm:text-base">
                    {title}
                </h2>

                <div className="mt-1.5 flex items-center gap-2 text-sm text-black sm:text-base">
                    <FileText
                        size={18}
                        className="shrink-0 text-emerald"
                    />
                    <span className="truncate">{documentType}</span>
                </div>

                <div className="mt-1 flex items-center gap-2 text-sm text-black sm:text-base">
                    <UserRound
                        size={18}
                        className="shrink-0 text-emerald"
                    />

                    <span className="truncate">{uploaderTeam}</span>
                </div>
            </div>

            {(onView || onEdit || onDelete || publishedAt) && (
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {(onView || onEdit || onDelete) && <div className="flex items-center gap-1.5">
                    {onView && (
                        <Button
                            type="button"
                            variant="info"
                            iconOnly
                            aria-label={`Lihat ${title}`}
                            title="Lihat arsip"
                            onClick={() => onView(document)} //maksud
                        >
                            <FileSearch size={18} />
                        </Button>
                    )}

                    {onEdit && (
                        <Button
                            type="button"
                            variant="warning"
                            iconOnly
                            aria-label={`Edit ${title}`}
                            title="Edit arsip"
                            onClick={() => onEdit(document)}
                        >
                            <SquarePen size={18} />
                        </Button>
                    )}

                    {onDelete && (
                        <Button
                            type="button"
                            variant="danger"
                            iconOnly
                            aria-label={`Hapus ${title}`}
                            title="Hapus arsip"
                            onClick={() => onDelete(document)}
                        >
                            <Trash size={18} />
                        </Button>
                    )}
                  </div>}
                  {publishedAt && (
                    <time dateTime={publishedAt} className="whitespace-nowrap text-xs text-dark-grey-green/65">
                        {formatPublishedDate(publishedAt)}
                    </time>
                  )}
                </div>
            )}
        </article>
    );

};

export default DocumentCard;
