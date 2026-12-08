import type { BillDto } from '@shared/types';
import styles from './styles.module.css';
import { useTheme } from '@app/providers';
import { useTranslation } from '@shared/lib';
import { MdDelete } from 'react-icons/md';

interface BillCardProps {
    bill: BillDto;
    onDelete?: (id: number) => void;
}

export const BillCard = ({ bill, onDelete }: BillCardProps) => {
    const { isDarkMode } = useTheme();
    const { t } = useTranslation(); // ← ГЛОБАЛЬНИЙ ПЕРЕКЛАД

    const getStatusColors = () => {
        const status = bill.status || 'Unknown';
        const isSuccess = status === 'Paid' || status === 'Completed';
        const isWarning = status === 'Pending';
        const isError = status === 'Cancelled' || status === 'Refunded';
        const isProcessing = status === 'Processing';

        if (isSuccess) return { border: '#2e7d32', bg: '#2e7d32' };
        if (isWarning) return { border: '#8a4b00', bg: '#8a4b00' };
        if (isError) return { border: '#b3261e', bg: '#b3261e' };
        if (isProcessing) return { border: '#0b5ea8', bg: '#0b5ea8' };
        return { border: '#555', bg: '#555' };
    };

    const colors = getStatusColors();

    const formatCurrency = (amount: number) => `${amount.toFixed(2)} ${bill.currency || 'EUR'}`;

    const formatDate = (dateString: string) =>
        new Date(dateString).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });

    // ← ПЕРЕКЛАД СТАТУСУ
    const statusKey = bill.status ? bill.status.toLowerCase() : 'unknown';
    const translatedStatus = t(`billStatus.${statusKey}`) || bill.status || 'Unknown';

    return (
        <div
            className={`${styles.billCard} ${isDarkMode ? styles.dark : ''}`}
            style={{
                borderLeftColor: colors.border,
                backgroundColor: isDarkMode ? '#1e1e1e' : 'white',
            }}
        >
            <div className={styles.amount} style={{ color: isDarkMode ? '#e0e0e0' : '#333' }}>
                {formatCurrency(bill.totalAmount)}
            </div>

            <div
                className={styles.status}
                style={{
                    backgroundColor: colors.bg,
                    color: 'white',
                }}
            >
                {translatedStatus.toUpperCase()} {/* ← ПЕРЕКЛАД */}
            </div>

            <div className={styles.date} style={{ color: isDarkMode ? '#bbb' : '#666' }}>
                {formatDate(bill.createdAt)}
            </div>

            {bill.updatedAt && (bill.status === 'Cancelled' || bill.status === 'Refunded') && (
                <div className={styles.date} style={{ color: isDarkMode ? '#bbb' : '#666' }}>
                    {formatDate(bill.updatedAt)}
                </div>
            )}

            {onDelete && bill.status !== 'Paid' && bill.status !== 'Completed' && (
                <button 
                    className={styles.deleteBtn}
                    onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(t('confirmDeleteBill') || 'Are you sure you want to delete this bill?')) {
                            onDelete(bill.id);
                        }
                    }}
                    title={t('deleteBill') || 'Delete Bill'}
                >
                    <MdDelete />
                </button>
            )}
        </div>
    );
};
