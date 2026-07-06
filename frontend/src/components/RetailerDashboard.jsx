import { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '../App';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Package, ShoppingBag, Store, LogOut, ShoppingCart, Edit, Trash2 } from 'lucide-react';

const RetailerDashboard = ({ user, onLogout }) => {
  const [wholesalerProducts, setWholesalerProducts] = useState([]);
  const [myInventory, setMyInventory] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showPurchaseDialog, setShowPurchaseDialog] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({ quantity: '', customer_price: '' });
  const [editInventory, setEditInventory] = useState(null);

  useEffect(() => {
    fetchWholesalerProducts();
    fetchMyInventory();
    fetchOrders();
  }, []);

  const fetchWholesalerProducts = async () => {
    try {
      const response = await axios.get(`${API}/wholesaler/products`);
      setWholesalerProducts(response.data);
    } catch (error) {
      toast.error('Failed to fetch wholesaler products');
    }
  };

  const fetchMyInventory = async () => {
    try {
      const response = await axios.get(`${API}/retailer/inventory/${user.id}`);
      setMyInventory(response.data);
    } catch (error) {
      toast.error('Failed to fetch inventory');
    }
  };

  const fetchOrders = async () => {
    try {
      const [purchases, sales] = await Promise.all([
        axios.get(`${API}/retailer/orders/purchases/${user.id}`),
        axios.get(`${API}/retailer/orders/sales/${user.id}`)
      ]);
      setPurchaseOrders(purchases.data);
      setSalesOrders(sales.data);
    } catch (error) {
      toast.error('Failed to fetch orders');
    }
  };

  const handlePurchaseFromWholesaler = async (e) => {
    e.preventDefault();
    if (!selectedProduct) return;
    
    try {
      // Create purchase order
      await axios.post(`${API}/retailer/purchase?retailer_id=${user.id}`, {
        items: [{
          product_id: selectedProduct.id,
          product_name: selectedProduct.name,
          quantity: parseInt(purchaseForm.quantity),
          price: selectedProduct.price,
          wholesaler_id: selectedProduct.wholesaler_id
        }]
      });

      // Add to inventory
      await axios.post(`${API}/retailer/inventory?retailer_id=${user.id}`, {
        wholesaler_product_id: selectedProduct.id,
        quantity: parseInt(purchaseForm.quantity),
        customer_price: parseFloat(purchaseForm.customer_price)
      });

      toast.success('Purchase successful! Product added to your inventory.');
      setShowPurchaseDialog(false);
      setSelectedProduct(null);
      setPurchaseForm({ quantity: '', customer_price: '' });
      fetchMyInventory();
      fetchOrders();
    } catch (error) {
      console.error('Purchase error:', error);
      toast.error(error.response?.data?.detail || 'Failed to complete purchase');
    }
  };

  const handleUpdateInventory = async (e) => {
    e.preventDefault();
    try {
      await axios.put(
        `${API}/retailer/inventory/${editInventory.id}?customer_price=${editInventory.customer_price}&stock=${editInventory.stock}`
      );
      toast.success('Inventory updated successfully');
      setEditInventory(null);
      fetchMyInventory();
    } catch (error) {
      toast.error('Failed to update inventory');
    }
  };

  const handleDeleteInventory = async (inventoryId) => {
    if (!window.confirm('Remove this product from your inventory?')) return;
    
    try {
      await axios.delete(`${API}/retailer/inventory/${inventoryId}`);
      toast.success('Product removed from inventory');
      fetchMyInventory();
    } catch (error) {
      toast.error('Failed to remove product');
    }
  };

  const totalRevenue = salesOrders.reduce((sum, order) => sum + order.total_amount, 0);
  const totalSpent = purchaseOrders.reduce((sum, order) => sum + order.total_amount, 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-slate-900 to-gray-900">
      {/* Header */}
      <div className="glass-card mx-4 mt-4 p-6 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-white" data-testid="retailer-dashboard-title">Retailer Dashboard</h1>
          <p className="text-slate-400 mt-1">Welcome back, {user.name} | {user.city}</p>
        </div>
        <Button onClick={onLogout} variant="outline" data-testid="logout-button">
          <LogOut className="w-4 h-4 mr-2" />
          Logout
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mx-4 mt-6">
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-slate-300 text-sm">My Inventory</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-white" data-testid="inventory-count">{myInventory.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-slate-300 text-sm">Sales Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-white" data-testid="sales-revenue">${totalRevenue.toFixed(2)}</p>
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
            <CardTitle className="text-slate-300 text-sm">Profit</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-white" data-testid="profit">${(totalRevenue - totalSpent).toFixed(2)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <div className="mx-4 mt-6 mb-8">
        <Tabs defaultValue="browse" className="space-y-6">
          <TabsList className="glass-card p-1">
            <TabsTrigger value="browse" data-testid="browse-tab">
              <ShoppingCart className="w-4 h-4 mr-2" />
              Browse Wholesalers
            </TabsTrigger>
            <TabsTrigger value="inventory" data-testid="inventory-tab">
              <Store className="w-4 h-4 mr-2" />
              My Inventory
            </TabsTrigger>
            <TabsTrigger value="orders" data-testid="orders-tab">
              <ShoppingBag className="w-4 h-4 mr-2" />
              Orders
            </TabsTrigger>
          </TabsList>

          <TabsContent value="browse">
            <div className="glass-card p-6">
              <h2 className="text-2xl font-bold text-white mb-6">Wholesaler Products</h2>
              <div className="grid-auto-fit" data-testid="wholesaler-products-grid">
                {wholesalerProducts.map((product) => (
                  <div key={product.id} className="product-card" data-testid={`wholesaler-product-${product.id}`}>
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="w-full h-48 object-cover rounded-lg mb-4"
                    />
                    <h3 className="text-xl font-bold text-white mb-2">{product.name}</h3>
                    <p className="text-slate-400 text-sm mb-3">{product.description}</p>
                    <div className="flex justify-between items-center mb-3">
                      <span className="text-blue-400 font-semibold">${product.price}</span>
                      <span className="text-slate-400 text-sm">Stock: {product.stock}</span>
                    </div>
                    <p className="text-slate-500 text-xs mb-2">By: {product.wholesaler_name}</p>
                    <span className="inline-block px-3 py-1 bg-slate-700 text-slate-300 rounded-full text-xs mb-4">
                      {product.category}
                    </span>
                    <Button
                      className="w-full"
                      onClick={() => {
                        setSelectedProduct(product);
                        setPurchaseForm({ quantity: '', customer_price: '' });
                        setShowPurchaseDialog(true);
                      }}
                      data-testid={`purchase-button-${product.id}`}
                    >
                      Purchase
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {/* Purchase Dialog */}
            <Dialog open={showPurchaseDialog} onOpenChange={setShowPurchaseDialog}>
              <DialogContent className="bg-slate-800 border-slate-700">
                <DialogHeader>
                  <DialogTitle className="text-white">
                    Purchase {selectedProduct?.name}
                  </DialogTitle>
                </DialogHeader>
                {selectedProduct && (
                  <form onSubmit={handlePurchaseFromWholesaler} className="space-y-4">
                    <div>
                      <Label>Quantity</Label>
                      <Input
                        data-testid="purchase-quantity-input"
                        type="number"
                        min="1"
                        max={selectedProduct.stock}
                        value={purchaseForm.quantity}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, quantity: e.target.value })}
                        required
                        className="bg-slate-700 border-slate-600"
                      />
                    </div>
                    <div>
                      <Label>Set Customer Price ($)</Label>
                      <Input
                        data-testid="customer-price-input"
                        type="number"
                        step="0.01"
                        min={selectedProduct.price}
                        value={purchaseForm.customer_price}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, customer_price: e.target.value })}
                        required
                        className="bg-slate-700 border-slate-600"
                      />
                      <p className="text-slate-400 text-xs mt-1">
                        Wholesale price: ${selectedProduct.price}
                      </p>
                    </div>
                    <div className="bg-slate-900/50 p-3 rounded-lg">
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-slate-400">Total Cost:</span>
                        <span className="text-white">
                          ${(selectedProduct.price * (purchaseForm.quantity || 0)).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Potential Revenue:</span>
                        <span className="text-green-400">
                          ${((purchaseForm.customer_price || 0) * (purchaseForm.quantity || 0)).toFixed(2)}
                        </span>
                      </div>
                    </div>
                    <Button type="submit" className="w-full" data-testid="confirm-purchase-button">
                      Confirm Purchase
                    </Button>
                  </form>
                )}
              </DialogContent>
            </Dialog>
          </TabsContent>

          <TabsContent value="inventory">
            <div className="glass-card p-6">
              <h2 className="text-2xl font-bold text-white mb-6">My Inventory</h2>
              <div className="grid-auto-fit" data-testid="inventory-grid">
                {myInventory.map((item) => (
                  <div key={item.id} className="product-card" data-testid={`inventory-item-${item.id}`}>
                    <img
                      src={item.product_image_url}
                      alt={item.product_name}
                      className="w-full h-48 object-cover rounded-lg mb-4"
                    />
                    <h3 className="text-xl font-bold text-white mb-2">{item.product_name}</h3>
                    <p className="text-slate-400 text-sm mb-3">{item.product_description}</p>
                    <div className="space-y-2 mb-4">
                      <div className="flex justify-between">
                        <span className="text-slate-400 text-sm">Wholesale:</span>
                        <span className="text-slate-300">${item.wholesale_price}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400 text-sm">Customer Price:</span>
                        <span className="text-green-400 font-semibold">${item.customer_price}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400 text-sm">Stock:</span>
                        <span className="text-white">{item.stock}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400 text-sm">Profit/Unit:</span>
                        <span className="text-blue-400">${(item.customer_price - item.wholesale_price).toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditInventory({ ...item })}
                            data-testid={`edit-inventory-${item.id}`}
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="bg-slate-800 border-slate-700">
                          <DialogHeader>
                            <DialogTitle className="text-white">Edit Inventory</DialogTitle>
                          </DialogHeader>
                          {editInventory && (
                            <form onSubmit={handleUpdateInventory} className="space-y-4">
                              <div>
                                <Label>Customer Price ($)</Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  value={editInventory.customer_price}
                                  onChange={(e) => setEditInventory({ ...editInventory, customer_price: parseFloat(e.target.value) })}
                                  required
                                  className="bg-slate-700 border-slate-600"
                                  data-testid="edit-price-input"
                                />
                              </div>
                              <div>
                                <Label>Stock</Label>
                                <Input
                                  type="number"
                                  value={editInventory.stock}
                                  onChange={(e) => setEditInventory({ ...editInventory, stock: parseInt(e.target.value) })}
                                  required
                                  className="bg-slate-700 border-slate-600"
                                  data-testid="edit-stock-input"
                                />
                              </div>
                              <Button type="submit" className="w-full" data-testid="update-inventory-button">
                                Update
                              </Button>
                            </form>
                          )}
                        </DialogContent>
                      </Dialog>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleDeleteInventory(item.id)}
                        data-testid={`delete-inventory-${item.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {myInventory.length === 0 && (
                <div className="text-center py-12" data-testid="no-inventory-message">
                  <Store className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                  <p className="text-slate-400">No inventory yet. Purchase from wholesalers!</p>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="orders">
            <div className="space-y-6">
              {/* Purchase Orders */}
              <div className="glass-card p-6">
                <h2 className="text-2xl font-bold text-white mb-6">My Purchases from Wholesalers</h2>
                <div className="space-y-4" data-testid="purchase-orders-list">
                  {purchaseOrders.map((order) => (
                    <div key={order.id} className="product-card" data-testid={`purchase-order-${order.id}`}>
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="text-lg font-semibold text-white">Order #{order.id.slice(0, 8)}</h3>
                          <p className="text-slate-400 text-sm">From: {order.seller_name}</p>
                          <p className="text-slate-400 text-sm">
                            {new Date(order.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span className={`status-badge status-${order.status}`}>{order.status}</span>
                      </div>
                      <div className="space-y-2 mb-4">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between text-sm">
                            <span className="text-slate-300">{item.product_name} x {item.quantity}</span>
                            <span className="text-blue-400">${item.price * item.quantity}</span>
                          </div>
                        ))}
                      </div>
                      <div className="border-t border-slate-700 pt-3">
                        <div className="flex justify-between items-center">
                          <span className="text-white font-semibold">Total:</span>
                          <span className="text-2xl font-bold text-blue-400">${order.total_amount.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {purchaseOrders.length === 0 && (
                  <div className="text-center py-12">
                    <ShoppingBag className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <p className="text-slate-400">No purchase orders yet</p>
                  </div>
                )}
              </div>

              {/* Sales Orders */}
              <div className="glass-card p-6">
                <h2 className="text-2xl font-bold text-white mb-6">Sales to Customers</h2>
                <div className="space-y-4" data-testid="sales-orders-list">
                  {salesOrders.map((order) => (
                    <div key={order.id} className="product-card" data-testid={`sales-order-${order.id}`}>
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="text-lg font-semibold text-white">Order #{order.id.slice(0, 8)}</h3>
                          <p className="text-slate-400 text-sm">Customer: {order.buyer_name}</p>
                          <p className="text-slate-400 text-sm">
                            {new Date(order.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span className={`status-badge status-${order.status}`}>{order.status}</span>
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
                          <span className="text-2xl font-bold text-green-400">${order.total_amount.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {salesOrders.length === 0 && (
                  <div className="text-center py-12">
                    <ShoppingBag className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <p className="text-slate-400">No sales yet</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default RetailerDashboard;