import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '../App';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { ShoppingBag, Package, LogOut, ShoppingCart, MapPin, Filter } from 'lucide-react';

const CustomerDashboard = ({ user, onLogout }) => {
  const [products, setProducts] = useState([]);
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState([]);
  const [cities, setCities] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCity, setSelectedCity] = useState(user.city);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [showCart, setShowCart] = useState(false);

  useEffect(() => {
    fetchProducts();
    fetchOrders();
    fetchFilters();
    checkPaymentStatus();
  }, []);

  const checkPaymentStatus = async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get('session_id');
    const paymentStatus = urlParams.get('payment');

    if (paymentStatus === 'cancelled') {
      toast.error('Payment was cancelled');
      // Clear URL params
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    if (sessionId) {
      toast.info('Verifying payment...');
      
      // Poll payment status
      let attempts = 0;
      const maxAttempts = 5;
      const pollInterval = 2000;

      const pollStatus = async () => {
        if (attempts >= maxAttempts) {
          toast.error('Payment verification timed out. Please check your orders.');
          window.history.replaceState({}, document.title, window.location.pathname);
          return;
        }

        try {
          const response = await axios.get(`${API}/payments/checkout-status/${sessionId}`);
          const data = response.data;

          if (data.payment_status === 'paid') {
            toast.success('Payment successful! Your order has been placed.');
            setCart([]);
            fetchOrders();
            fetchProducts();
            window.history.replaceState({}, document.title, window.location.pathname);
            return;
          } else if (data.status === 'expired') {
            toast.error('Payment session expired. Please try again.');
            window.history.replaceState({}, document.title, window.location.pathname);
            return;
          }

          // Continue polling
          attempts++;
          setTimeout(pollStatus, pollInterval);
        } catch (error) {
          console.error('Error checking payment status:', error);
          toast.error('Error verifying payment. Please check your orders.');
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      };

      pollStatus();
    }
  };

  useEffect(() => {
    filterProducts();
  }, [selectedCity, selectedCategory, searchQuery, minPrice, maxPrice, products]);

  const fetchProducts = async () => {
    try {
      const response = await axios.get(`${API}/customer/products`);
      setProducts(response.data);
    } catch (error) {
      toast.error('Failed to fetch products');
    }
  };

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`${API}/customer/orders/${user.id}`);
      setOrders(response.data);
    } catch (error) {
      toast.error('Failed to fetch orders');
    }
  };

  const fetchFilters = async () => {
    try {
      const [citiesRes, categoriesRes] = await Promise.all([
        axios.get(`${API}/cities`),
        axios.get(`${API}/categories`)
      ]);
      setCities(citiesRes.data);
      setCategories(categoriesRes.data);
    } catch (error) {
      console.error('Failed to fetch filters');
    }
  };

  const filterProducts = () => {
    let filtered = [...products];
    
    if (selectedCity && selectedCity !== 'all') {
      filtered = filtered.filter(p => p.retailer_city === selectedCity);
    }
    
    if (selectedCategory && selectedCategory !== 'all') {
      filtered = filtered.filter(p => p.product_category === selectedCategory);
    }
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(p => 
        p.product_name.toLowerCase().includes(query) ||
        p.product_description.toLowerCase().includes(query) ||
        p.retailer_name.toLowerCase().includes(query)
      );
    }
    
    if (minPrice !== '') {
      filtered = filtered.filter(p => p.customer_price >= parseFloat(minPrice));
    }
    
    if (maxPrice !== '') {
      filtered = filtered.filter(p => p.customer_price <= parseFloat(maxPrice));
    }
    
    setFilteredProducts(filtered);
  };

  const addToCart = (product) => {
    const existing = cart.find(item => item.id === product.id);
    if (existing) {
      setCart(cart.map(item => 
        item.id === product.id 
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      setCart([...cart, { ...product, quantity: 1 }]);
    }
    toast.success('Added to cart');
  };

  const removeFromCart = (productId) => {
    setCart(cart.filter(item => item.id !== productId));
  };

  const updateCartQuantity = (productId, quantity) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart(cart.map(item => 
      item.id === productId ? { ...item, quantity } : item
    ));
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error('Cart is empty');
      return;
    }

    try {
      const cartItems = cart.map(item => ({
        product_id: item.id,
        product_name: item.product_name,
        quantity: item.quantity,
        price: item.customer_price,
        retailer_id: item.retailer_id
      }));

      // Get origin URL for payment redirect
      const originUrl = window.location.origin;

      // Create Stripe checkout session
      const response = await axios.post(
        `${API}/payments/create-checkout?customer_id=${user.id}`,
        {
          cart_items: cartItems,
          origin_url: originUrl
        }
      );

      // Redirect to Stripe checkout
      if (response.data.url) {
        window.location.href = response.data.url;
      } else {
        throw new Error('No checkout URL received');
      }
    } catch (error) {
      console.error('Checkout error:', error);
      toast.error(error.response?.data?.detail || 'Failed to initiate checkout');
    }
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.customer_price * item.quantity), 0);
  const totalSpent = orders.reduce((sum, order) => sum + order.total_amount, 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-slate-900 to-gray-900">
      {/* Header */}
      <div className="glass-card mx-4 mt-4 p-6 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-white" data-testid="customer-dashboard-title">Customer Dashboard</h1>
          <p className="text-slate-400 mt-1">Welcome, {user.name} | <MapPin className="inline w-4 h-4" /> {user.city}</p>
        </div>
        <div className="flex gap-3">
          <Button onClick={() => setShowCart(true)} variant="outline" data-testid="cart-button">
            <ShoppingCart className="w-4 h-4 mr-2" />
            Cart ({cart.length})
          </Button>
          <Button onClick={onLogout} variant="outline" data-testid="logout-button">
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mx-4 mt-6">
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-slate-300 text-sm">Total Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-white" data-testid="total-orders-count">{orders.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-slate-300 text-sm">Total Spent</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-white" data-testid="total-spent">${totalSpent.toFixed(2)}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-slate-300 text-sm">Cart Items</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-white" data-testid="cart-items-count">{cart.length}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <div className="mx-4 mt-6 mb-8">
        <Tabs defaultValue="products" className="space-y-6">
          <TabsList className="glass-card p-1">
            <TabsTrigger value="products" data-testid="products-tab">
              <Package className="w-4 h-4 mr-2" />
              Browse Products
            </TabsTrigger>
            <TabsTrigger value="orders" data-testid="orders-tab">
              <ShoppingBag className="w-4 h-4 mr-2" />
              My Orders
            </TabsTrigger>
          </TabsList>

          <TabsContent value="products">
            <div className="glass-card p-6">
              {/* Filters */}
              <div className="space-y-4 mb-6">
                {/* Search Bar */}
                <div className="relative">
                  <Input
                    type="text"
                    placeholder="Search products, retailers..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    data-testid="search-input"
                    className="bg-slate-800/50 border-slate-700 pl-10"
                  />
                  <Package className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>

                {/* Filter Row */}
                <div className="flex items-center gap-4 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Filter className="w-5 h-5 text-slate-400" />
                    <span className="text-white font-semibold">Filters:</span>
                  </div>
                  
                  <div className="flex-1 min-w-[200px] max-w-xs">
                    <Select value={selectedCity} onValueChange={setSelectedCity}>
                      <SelectTrigger data-testid="city-filter" className="bg-slate-800/50 border-slate-700">
                        <SelectValue placeholder="Filter by city" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Cities</SelectItem>
                        {cities.map(city => (
                          <SelectItem key={city} value={city} data-testid={`city-option-${city}`}>{city}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="flex-1 min-w-[200px] max-w-xs">
                    <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                      <SelectTrigger data-testid="category-filter" className="bg-slate-800/50 border-slate-700">
                        <SelectValue placeholder="Filter by category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        {categories.map(category => (
                          <SelectItem key={category} value={category} data-testid={`category-option-${category}`}>{category}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button
                    variant="outline"
                    onClick={() => {
                      setSelectedCity(user.city);
                      setSelectedCategory('all');
                    }}
                    data-testid="show-local-button"
                  >
                    <MapPin className="w-4 h-4 mr-2" />
                    Show Local Only
                  </Button>
                </div>

                {/* Price Range Filter */}
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="text-white font-semibold">Price Range:</span>
                  <div className="flex items-center gap-2">
                    <Label className="text-slate-400 text-sm">Min</Label>
                    <Input
                      type="number"
                      placeholder="$0"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      data-testid="min-price-input"
                      className="bg-slate-800/50 border-slate-700 w-28"
                      step="0.01"
                      min="0"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-slate-400 text-sm">Max</Label>
                    <Input
                      type="number"
                      placeholder="$999"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      data-testid="max-price-input"
                      className="bg-slate-800/50 border-slate-700 w-28"
                      step="0.01"
                      min="0"
                    />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setMinPrice('');
                      setMaxPrice('');
                      setSelectedCity('all');
                      setSelectedCategory('all');
                    }}
                    data-testid="clear-filters-button"
                  >
                    Clear All Filters
                  </Button>
                </div>

                {/* Active Filters Display */}
                {(searchQuery || minPrice || maxPrice || selectedCity !== 'all' || selectedCategory !== 'all') && (
                  <div className="flex items-center gap-2 flex-wrap text-sm" data-testid="active-filters">
                    <span className="text-slate-400">Active filters:</span>
                    {searchQuery && (
                      <span className="px-3 py-1 bg-blue-500/20 text-blue-400 rounded-full border border-blue-500/30">
                        Search: "{searchQuery}"
                      </span>
                    )}
                    {selectedCity !== 'all' && (
                      <span className="px-3 py-1 bg-purple-500/20 text-purple-400 rounded-full border border-purple-500/30">
                        City: {selectedCity}
                      </span>
                    )}
                    {selectedCategory !== 'all' && (
                      <span className="px-3 py-1 bg-green-500/20 text-green-400 rounded-full border border-green-500/30">
                        Category: {selectedCategory}
                      </span>
                    )}
                    {minPrice && (
                      <span className="px-3 py-1 bg-orange-500/20 text-orange-400 rounded-full border border-orange-500/30">
                        Min: ${minPrice}
                      </span>
                    )}
                    {maxPrice && (
                      <span className="px-3 py-1 bg-orange-500/20 text-orange-400 rounded-full border border-orange-500/30">
                        Max: ${maxPrice}
                      </span>
                    )}
                  </div>
                )}

                {/* Results Count */}
                <div className="text-slate-400 text-sm">
                  Showing <span className="text-white font-semibold" data-testid="products-count">{filteredProducts.length}</span> products
                </div>
              </div>

              <div className="grid-auto-fit" data-testid="products-grid">
                {filteredProducts.map((product) => (
                  <div key={product.id} className="product-card" data-testid={`product-card-${product.id}`}>
                    <img
                      src={product.product_image_url}
                      alt={product.product_name}
                      className="w-full h-48 object-cover rounded-lg mb-4"
                    />
                    <h3 className="text-xl font-bold text-white mb-2">{product.product_name}</h3>
                    <p className="text-slate-400 text-sm mb-3">{product.product_description}</p>
                    <div className="space-y-2 mb-4">
                      <div className="flex justify-between items-center">
                        <span className="text-green-400 text-2xl font-bold">${product.customer_price}</span>
                        <span className="text-slate-400 text-sm">Stock: {product.stock}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <MapPin className="w-4 h-4 text-blue-400" />
                        <span className="text-slate-300">{product.retailer_name} - {product.retailer_city}</span>
                      </div>
                      <span className="inline-block px-3 py-1 bg-slate-700 text-slate-300 rounded-full text-xs">
                        {product.product_category}
                      </span>
                    </div>
                    <Button
                      className="w-full"
                      onClick={() => addToCart(product)}
                      disabled={product.stock === 0}
                      data-testid={`add-to-cart-${product.id}`}
                    >
                      <ShoppingCart className="w-4 h-4 mr-2" />
                      Add to Cart
                    </Button>
                  </div>
                ))}
              </div>

              {filteredProducts.length === 0 && (
                <div className="text-center py-12" data-testid="no-products-message">
                  <Package className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                  <p className="text-slate-400">No products available with selected filters</p>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="orders">
            <div className="glass-card p-6">
              <h2 className="text-2xl font-bold text-white mb-6">My Orders</h2>
              <div className="space-y-4" data-testid="orders-list">
                {orders.map((order) => (
                  <div key={order.id} className="product-card" data-testid={`order-card-${order.id}`}>
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-white">Order #{order.id.slice(0, 8)}</h3>
                        <p className="text-slate-400 text-sm">Retailer: {order.seller_name}</p>
                        <p className="text-slate-400 text-sm">
                          {new Date(order.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <span className={`status-badge status-${order.status}`} data-testid={`order-status-${order.id}`}>
                        {order.status}
                      </span>
                    </div>
                    <div className="space-y-2 mb-4">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between text-sm">
                          <span className="text-slate-300">{item.product_name} x {item.quantity}</span>
                          <span className="text-green-400">${item.price * item.quantity}</span>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-slate-700 pt-3">
                      <div className="flex justify-between items-center">
                        <span className="text-white font-semibold">Total:</span>
                        <span className="text-2xl font-bold text-green-400" data-testid={`order-total-${order.id}`}>
                          ${order.total_amount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {orders.length === 0 && (
                <div className="text-center py-12" data-testid="no-orders-message">
                  <ShoppingBag className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                  <p className="text-slate-400">No orders yet. Start shopping!</p>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Cart Dialog */}
      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="bg-slate-800 border-slate-700 max-w-2xl" data-testid="cart-dialog">
          <DialogHeader>
            <DialogTitle className="text-white text-2xl">Shopping Cart</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-96 overflow-y-auto">
            {cart.map((item) => (
              <div key={item.id} className="flex gap-4 p-4 bg-slate-900/50 rounded-lg" data-testid={`cart-item-${item.id}`}>
                <img
                  src={item.product_image_url}
                  alt={item.product_name}
                  className="w-20 h-20 object-cover rounded-lg"
                />
                <div className="flex-1">
                  <h4 className="text-white font-semibold">{item.product_name}</h4>
                  <p className="text-slate-400 text-sm">{item.retailer_name}</p>
                  <p className="text-green-400 font-semibold">${item.customer_price}</p>
                </div>
                <div className="flex flex-col items-end justify-between">
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => removeFromCart(item.id)}
                    data-testid={`remove-from-cart-${item.id}`}
                  >
                    Remove
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                      data-testid={`decrease-quantity-${item.id}`}
                    >
                      -
                    </Button>
                    <span className="text-white font-semibold w-8 text-center" data-testid={`cart-quantity-${item.id}`}>
                      {item.quantity}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                      disabled={item.quantity >= item.stock}
                      data-testid={`increase-quantity-${item.id}`}
                    >
                      +
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {cart.length === 0 ? (
            <div className="text-center py-8" data-testid="empty-cart-message">
              <ShoppingCart className="w-16 h-16 mx-auto text-slate-600 mb-4" />
              <p className="text-slate-400">Your cart is empty</p>
            </div>
          ) : (
            <div className="border-t border-slate-700 pt-4 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-white text-xl font-semibold">Total:</span>
                <span className="text-3xl font-bold text-green-400" data-testid="cart-total">
                  ${cartTotal.toFixed(2)}
                </span>
              </div>
              <Button onClick={handleCheckout} className="w-full" data-testid="checkout-button">
                Checkout
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomerDashboard;