import { useState, useEffect, useRef } from 'react';
import { MdClose } from 'react-icons/md';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import PaymentService from '../../services/PaymentService';
import BillService from '../../services/BillService';
import { Loader } from '@shared/ui';
import { priceInCents } from '@shared/lib/cartPricing';
import { useModalFocus } from '@shared/lib/useModalFocus';
import styles from './PaymentModal.module.css';

const DEMO_PAYMENT = import.meta.env.VITE_PAYMENT_MODE === 'demo';
const STRIPE_PUBLIC_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
const stripePromise = DEMO_PAYMENT || !STRIPE_PUBLIC_KEY ? null : loadStripe(STRIPE_PUBLIC_KEY);

interface PaymentModalProps {
    isOpen: boolean;
    onClose: () => void;
    totalAmount: number;
    currency: string;
    currencySymbol: string;
    bonusPointsUsed?: number;
    cartItems: Array<{
        productId: number;
        quantity: number;
        price: number;
    }>;
    onPaymentSuccess: () => void;
    language?: 'en' | 'uk';
    isDarkMode?: boolean;
}

interface PaymentFormProps {
    totalAmount: number;
    currency: string;
    currencySymbol: string;
    bonusPointsUsed?: number;
    cartItems: PaymentModalProps['cartItems'];
    onClose: () => void;
    onPaymentSuccess: () => void;
    language: 'en' | 'uk';
    isDarkMode: boolean;
}

const PaymentForm = ({
    totalAmount,
    currency,
    bonusPointsUsed = 0,
    cartItems,
    onClose,
    onPaymentSuccess,
    language,
    isDarkMode,
}: PaymentFormProps) => {
    const stripe = useStripe();
    const elements = useElements();
    const [error, setError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const [clientSecret, setClientSecret] = useState<string | null>(null);
    const [billTotal, setBillTotal] = useState<number | null>(null);
    const [billCurrency, setBillCurrency] = useState<string | null>(null);
    const [declined, setDeclined] = useState(false);
    const [acceptedUpdatedPrice, setAcceptedUpdatedPrice] = useState(false);
    const initializationStarted = useRef(false);
    const submissionStarted = useRef(false);
    const payButtonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (acceptedUpdatedPrice) payButtonRef.current?.focus();
    }, [acceptedUpdatedPrice]);

    const t = language === 'uk' ? {
        orderSummary: 'Деталі замовлення',
        subtotal: 'Підсумок',
        total: 'Всього',
        paymentMethod: 'Спосіб оплати',
        pay: 'Оплатити',
        cancel: 'Скасувати',
        processing: 'Обробка...',
        creatingOrder: 'Створення замовлення...',
        paymentFailed: 'Помилка оплати',
        paymentDeclined: 'Тестову оплату відхилено. Кошик збережено.',
        decline: 'Відхилити тестову оплату',
        demo: 'Тестова оплата без реального списання',
        priceChanged: 'Ціна змінилася. Підтвердьте нову суму перед оплатою.',
        acceptPrice: 'Прийняти нову суму',
    } : {
        orderSummary: 'Order Summary',
        subtotal: 'Subtotal',
        total: 'Total',
        paymentMethod: 'Payment Method',
        pay: 'Pay',
        cancel: 'Cancel',
        processing: 'Processing...',
        creatingOrder: 'Creating order...',
        paymentFailed: 'Payment failed',
        paymentDeclined: 'Demo payment declined. Your cart is unchanged.',
        decline: 'Decline demo payment',
        demo: 'Demo payment; no real charge',
        priceChanged: 'The price changed. Review and accept the new total before paying.',
        acceptPrice: 'Accept new total',
    };

    const priceChanged = billTotal !== null && priceInCents(billTotal) !== priceInCents(totalAmount);

    useEffect(() => {
        if (initializationStarted.current) return;
        initializationStarted.current = true;

        const createBillAndPaymentIntent = async () => {
            try {
                setProcessing(true);
                setError(null);

                // The server takes the owner from the authenticated token.
                const token = localStorage.getItem('authToken') || sessionStorage.getItem('authToken');
                if (!token) {
                    throw new Error('User not authenticated');
                }

                if (cartItems.length === 0) {
                    throw new Error('An order must contain at least one item');
                }
                if (currency !== 'EUR') {
                    throw new Error('Only EUR checkout is currently supported. No order was created.');
                }
                if (!DEMO_PAYMENT && !STRIPE_PUBLIC_KEY) {
                    throw new Error('Stripe publishable key is not configured. No order was created.');
                }
                // Создаем счет
                const bill = await BillService.createBill({
                    currency: currency || 'EUR',
                    bonusPointsUsed,
                    items: cartItems,
                });

                if (!bill) {
                    throw new Error('Failed to create bill');
                }
                if (bill.currency !== 'EUR' || !Number.isFinite(bill.totalAmount) || bill.totalAmount <= 0) {
                    throw new Error('The server returned an unsupported bill amount or currency.');
                }
                setBillTotal(bill.totalAmount);
                setBillCurrency(bill.currency);

                // Создаем платежное намерение
                const paymentIntent = await PaymentService.createPaymentIntent(bill.id);

                if (!paymentIntent || !paymentIntent.paymentIntentId) {
                    throw new Error('Failed to create payment intent');
                }

                setClientSecret(paymentIntent.paymentIntentId);
            } catch (err: unknown) {
                setError(err instanceof Error ? err.message : 'Failed to initialize payment');
                console.error('Payment initialization error:', err);
            } finally {
                setProcessing(false);
            }
        };

        createBillAndPaymentIntent();
    }, [totalAmount, bonusPointsUsed, cartItems, currency]);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();

        if (submissionStarted.current || !clientSecret || (priceChanged && !acceptedUpdatedPrice) || (!DEMO_PAYMENT && (!stripe || !elements))) {
            return;
        }

        submissionStarted.current = true;
        setProcessing(true);
        setError(null);

        try {
            if (DEMO_PAYMENT) {
                const completed = await PaymentService.completePayment(clientSecret);
                if (!completed?.success) throw new Error(t.paymentFailed);
            } else {
                const cardElement = elements!.getElement(CardElement);
                if (!cardElement) throw new Error('Card element not found');
                const { error: stripeError, paymentIntent } = await stripe!.confirmCardPayment(clientSecret, {
                    payment_method: { card: cardElement },
                });
                if (stripeError) throw new Error(stripeError.message);
                if (paymentIntent?.status !== 'succeeded') throw new Error(t.paymentFailed);
                const completed = await PaymentService.completePayment(paymentIntent.id);
                if (!completed?.success) throw new Error(t.paymentFailed);
            }
            onPaymentSuccess();
            onClose();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : t.paymentFailed);
            console.error('Payment error:', err);
        } finally {
            setProcessing(false);
            submissionStarted.current = false;
        }
    };

    const handleDecline = async () => {
        if (!DEMO_PAYMENT || !clientSecret || submissionStarted.current) return;
        submissionStarted.current = true;
        setProcessing(true);
        try {
            await PaymentService.updatePaymentStatus({ paymentIntentId: clientSecret, paymentMethod: '', action: 'decline' });
            setDeclined(true);
            setError(t.paymentDeclined);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : t.paymentFailed);
        } finally {
            submissionStarted.current = false;
            setProcessing(false);
        }
    };

    const handleCancel = async () => {
        if (DEMO_PAYMENT && clientSecret && !submissionStarted.current) {
            try {
                await PaymentService.updatePaymentStatus({ paymentIntentId: clientSecret, paymentMethod: '', action: 'cancel' });
            } catch { /* Closing a pending demo intent never clears the cart. */ }
        }
        onClose();
    };

    if (!clientSecret) {
        return (
            <div className={styles.loading}>
                {error ? (
                    <div className={`${styles.errorMessage} ${isDarkMode ? styles.dark : ''}`}>
                        <p>{error}</p>
                        <button 
                            type="button" 
                            onClick={onClose} 
                            className={styles.cancelButton}
                            style={{ marginTop: '16px' }}
                        >
                            {t.cancel}
                        </button>
                    </div>
                ) : (
                    <>
                        <Loader size="medium" />
                        <p>{t.creatingOrder}</p>
                    </>
                )}
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit}>
            {DEMO_PAYMENT && <p>{t.demo}</p>}
            <div className={styles.orderSummary}>
                <h3>{t.orderSummary}</h3>
                <div className={styles.summaryRow}>
                    <span>{t.subtotal}</span>
                    <span>{billTotal!.toFixed(2)} {billCurrency}</span>
                </div>
                <div className={`${styles.summaryRow} ${styles.total}`}>
                    <span>{t.total}</span>
                    <span>{billTotal!.toFixed(2)} {billCurrency}</span>
                </div>
            </div>

            {priceChanged && !acceptedUpdatedPrice && (
                <div className={styles.errorMessage} role="status">
                    <p>{t.priceChanged} {billTotal!.toFixed(2)} {billCurrency}</p>
                    <button type="button" onClick={() => setAcceptedUpdatedPrice(true)}>{t.acceptPrice}</button>
                </div>
            )}

            {!DEMO_PAYMENT && <div className={styles.paymentForm}>
                <div className={styles.formGroup}>
                    <label>{t.paymentMethod}</label>
                    <div className={styles.stripeElement}>
                        <CardElement
                            options={{
                                style: {
                                    base: {
                                        fontSize: '16px',
                                        color: isDarkMode ? '#e0e0e0' : '#1a1a1a',
                                        '::placeholder': {
                                            color: isDarkMode ? '#b0b0b0' : '#666666',
                                        },
                                    },
                                },
                            }}
                        />
                    </div>
                </div>
            </div>}

            {error && (
                <div className={`${styles.errorMessage} ${isDarkMode ? styles.dark : ''}`}>
                    {error}
                </div>
            )}

            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.cancelButton}
                    onClick={handleCancel}
                    disabled={processing}
                >
                    {t.cancel}
                </button>
                {DEMO_PAYMENT && (
                    <button type="button" className={styles.cancelButton} onClick={handleDecline} disabled={processing || declined}>
                        {t.decline}
                    </button>
                )}
                <button
                    ref={payButtonRef}
                    type="submit"
                    className={styles.payButton}
                    disabled={processing || declined || (priceChanged && !acceptedUpdatedPrice) || (!DEMO_PAYMENT && !stripe)}
                >
                    {processing ? t.processing : `${t.pay} ${billTotal!.toFixed(2)} ${billCurrency}`}
                </button>
            </div>
        </form>
    );
};

export const PaymentModal = ({
    isOpen,
    onClose,
    totalAmount,
    currency,
    currencySymbol,
    bonusPointsUsed = 0,
    cartItems,
    onPaymentSuccess,
    language = 'en',
    isDarkMode = false,
}: PaymentModalProps) => {
    const focus = useModalFocus(isOpen, onClose);
    const t = language === 'uk' ? {
        payment: 'Оплата',
    } : {
        payment: 'Payment',
    };

    if (!isOpen) return null;

    return (
        <>
            <div
                className={`${styles.overlay} ${isDarkMode ? styles.dark : ''}`}
                onClick={onClose}
            />
            <div ref={focus.dialogRef} role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title" onKeyDown={(event) => { event.stopPropagation(); focus.onKeyDown(event); }} className={`${styles.paymentModal} ${isDarkMode ? styles.dark : ''}`}>
                <div className={styles.header}>
                    <h2 id="payment-dialog-title">{t.payment}</h2>
                    <button ref={focus.closeRef} className={styles.closeBtn} onClick={onClose} aria-label="Close payment">
                        <MdClose />
                    </button>
                </div>

                <Elements stripe={stripePromise}>
                    <PaymentForm
                        totalAmount={totalAmount}
                        currency={currency}
                        currencySymbol={currencySymbol}
                        bonusPointsUsed={bonusPointsUsed}
                        cartItems={cartItems}
                        onClose={onClose}
                        onPaymentSuccess={onPaymentSuccess}
                        language={language}
                        isDarkMode={isDarkMode}
                    />
                </Elements>
            </div>
        </>
    );
};
