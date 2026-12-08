import { useState } from 'react';
import { MdKeyboardArrowDown } from 'react-icons/md';
import type { CartItem } from '@shared/types';
import { translations } from '@shared/lib/i18n';
import { CartItemComponent } from './CartItem';
import { PaymentModal } from '../../../components';
import styles from './styles.module.css';
import { useAppDispatch, useAppSelector } from '@shared/store/hooks';
import { setCurrency } from '@features/Currency/model/currencySlice';
import { COUNTRIES } from '@shared/const/countries';
import { canCheckout, getCartTotal, getUnitPrice } from '@shared/lib/cartPricing';
import { useModalFocus } from '@shared/lib/useModalFocus';

interface CartProps {
    isOpen: boolean;
    onClose: () => void;
    items: CartItem[];
    onUpdateQuantity: (gameId: number, quantity: number) => void;
    onRemoveItem: (gameId: number) => void;
    onToggleAccountType: (gameId: number) => void;
    onClearCart: () => void;
    language?: 'en' | 'uk';
    isDarkMode?: boolean;
}

export const Cart = ({
                         isOpen,
                         onClose,
                         items,
                         onUpdateQuantity,
                         onRemoveItem,
                         onToggleAccountType,
                         onClearCart,
                         language = 'en',
                         isDarkMode = false,
                     }: CartProps) => {
    const dispatch = useAppDispatch();
    const selectedCountry = useAppSelector(state => state.currency.selectedCountry);
    const [showCountryDropdown, setShowCountryDropdown] = useState(false);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const focus = useModalFocus(isOpen, onClose);

    const t = translations[language];
    const cart = t.cart;
    const countryNames = t.countries;

    const total = getCartTotal(items);
    const checkoutReady = canCheckout(items) && total > 0;
    const formattedTotal = total.toFixed(2);

    const handleGoToPayment = () => {
        if (!checkoutReady) return;
        setShowPaymentModal(true);
    };

    const handlePaymentSuccess = () => {
        onClearCart();
        setShowPaymentModal(false);
        alert(language === 'uk' ? 'Оплата успішна!' : 'Payment successful!');
    };

    if (!isOpen) return null;

    return (
        <>
            {/* Overlay */}
            <div
                className={`${styles.overlay} ${isDarkMode ? styles.dark : ''}`}
                onClick={onClose}
            />

            {/* Cart popup */}
            <div ref={focus.dialogRef} role="dialog" aria-modal="true" aria-labelledby="cart-dialog-title" onKeyDown={showPaymentModal ? undefined : focus.onKeyDown} className={`${styles.cartPopup} ${isDarkMode ? styles.dark : ''}`}>
                {/* Header */}
                <div className={styles.header}>
                    <h2 id="cart-dialog-title">{cart.shoppingCart}</h2>
                    <button ref={focus.closeRef} className={styles.continueBtn} onClick={onClose}>
                        {cart.continueShopping}
                    </button>
                </div>

                <div className={styles.content}>
                    {/* Left side - Items */}
                    <div className={styles.itemsList}>
                        {items.length === 0 ? (
                            <p className={styles.emptyCart}>{cart.emptyCart}</p>
                        ) : (
                            <>
                                {items.map(item => (
                                    <CartItemComponent
                                        key={item.game.id}
                                        item={item}
                                        language={language}
                                        isDarkMode={isDarkMode}
                                        currencySymbol={selectedCountry.symbol}
                                        onUpdateQuantity={onUpdateQuantity}
                                        onRemoveItem={onRemoveItem}
                                        onToggleAccountType={onToggleAccountType}
                                    />
                                ))}
                                <button className={styles.clearCartBtn} onClick={onClearCart}>
                                    {cart.clearCart}
                                </button>
                            </>
                        )}
                    </div>

                    {/* Right side - Summary */}
                    <div className={styles.summary}>
                        <div className={styles.countrySelect}>
                            <label>{cart.country}</label>
                            <div className={styles.dropdown}>
                                <button
                                    className={styles.countryBtn}
                                    onClick={() => setShowCountryDropdown(prev => !prev)}
                                >
                                    {countryNames[selectedCountry.nameKey as keyof typeof countryNames]} ({selectedCountry.currency})
                                    <MdKeyboardArrowDown
                                        className={`${styles.arrow} ${showCountryDropdown ? styles.rotated : ''}`}
                                    />
                                </button>
                                {showCountryDropdown && (
                                    <div className={`${styles.countryDropdown} ${styles.visible}`}>
                                        {COUNTRIES.map(country => (
                                            <button
                                                key={country.nameKey}
                                                className={styles.countryOption}
                                                onClick={() => {
                                                    dispatch(setCurrency(country));
                                                    setShowCountryDropdown(false);
                                                }}
                                            >
                                                {countryNames[country.nameKey as keyof typeof countryNames]} ({country.currency})
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className={styles.totalRow}>
                            <span>{cart.total}</span>
                            <span className={styles.totalPrice}>
                                {formattedTotal} {selectedCountry.symbol}
                            </span>
                        </div>

                        <div className={styles.finalTotal}>
                            <div className={styles.finalRow}>
                                <span>{cart.totalAmount}</span>
                                <div className={styles.priceColumn}>
                                    <span className={styles.finalPrice}>
                                        {formattedTotal} {selectedCountry.symbol}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <button
                            className={styles.paymentBtn}
                            onClick={handleGoToPayment}
                            disabled={!checkoutReady}
                        >
                            {cart.goToPayment}
                        </button>
                    </div>
                </div>
            </div>

            {/* Payment Modal */}
            <PaymentModal
                isOpen={showPaymentModal}
                onClose={() => {
                    setShowPaymentModal(false);
                }}
                totalAmount={total}
                currency={selectedCountry.currency}
                currencySymbol={selectedCountry.symbol}
                bonusPointsUsed={0}
                cartItems={items.map(item => ({
                    productId: item.game.id,
                    quantity: item.quantity,
                    price: getUnitPrice(item.game),
                }))}
                onPaymentSuccess={handlePaymentSuccess}
                language={language}
                isDarkMode={isDarkMode}
            />
        </>
    );
};
