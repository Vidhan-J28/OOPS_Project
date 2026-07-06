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
import { Package, ShoppingBag, LogOut, Plus, Edit, Trash2 } from 'lucide-react';

const WholesalerDashboard = ({ user, onLogout }) => {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState({
    name: '',
    description: '',
    category: '',
    price: '',
    stock: '',
    image_url: ''
  });

  useEffect(() => {
    fetchProducts();
    fetchOrders();
  }, []);

  const fetchProducts = async () => {
    try {
      const response = await axios.get(`${API}/wholesaler/products?wholesaler_id=${user.id}`);
      setProducts(response.data);
    } catch (error) {
      toast.error('Failed to fetch products');
    }
  };

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`${API}/wholesaler/orders/${user.id}`);
      setOrders(response.data);
    } catch (error) {
      toast.error('Failed to fetch orders');
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    try {
      if (editingProduct) {
        await axios.put(`${API}/wholesaler/products/${editingProduct.id}`, productForm);
        toast.success('Product updated successfully');
      } else {
        await axios.post(`${API}/wholesaler/products?wholesaler_id=${user.id}`, productForm);
        toast.success('Product added successfully');
      }
      setShowAddProduct(false);
      setEditingProduct(null);
      setProductForm({ name: '', description: '', category: '', price: '', stock: '', image_url: '' });
      fetchProducts();
    } catch (error) {
      toast.error('Failed to save product');
    }
  };

  const handleEditProduct = (product) => {
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      description: product.description,
      category: product.category,
      price: product.price.toString(),
      stock: product.stock.toString(),
      image_url: product.image_url
    });
    setShowAddProduct(true);
  };

  const handleDeleteProduct = async (productId) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    
    try {
      await axios.delete(`${API}/wholesaler/products/${productId}`);
      toast.success('Product deleted successfully');
      fetchProducts();
    } catch (error) {
      toast.error('Failed to delete product');
    }
  };

  const totalRevenue = orders.reduce((sum, order) => sum + order.total_amount, 0);
  const pendingOrders = orders.filter(o => o.status === 'pending').length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-slate-900 to-gray-900">
      {/* Header */}
      <div className="glass-card mx-4 mt-4 p-6 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-white" data-testid="wholesaler-dashboard-title">Wholesaler Dashboard</h1>
          <p className="text-slate-400 mt-1">Welcome back, {user.name}</p>
        </div>
        <Button onClick={onLogout} variant="outline" data-testid="logout-button">
          <LogOut className="w-4 h-4 mr-2" />
          Logout
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mx-4 mt-6">
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-slate-300 text-sm">Total Products</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-white" data-testid="total-products-count">{products.length}</p>
          </CardContent>
        </Card>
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
            <CardTitle className="text-slate-300 text-sm">Total Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-white" data-testid="total-revenue">${totalRevenue.toFixed(2)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <div className="mx-4 mt-6 mb-8">
        <Tabs defaultValue="products" className="space-y-6">
          <TabsList className="glass-card p-1">
            <TabsTrigger value="products" data-testid="products-tab">
              <Package className="w-4 h-4 mr-2" />
              Products
            </TabsTrigger>
            <TabsTrigger value="orders" data-testid="orders-tab">
              <ShoppingBag className="w-4 h-4 mr-2" />
              Orders
            </TabsTrigger>
          </TabsList>

          <TabsContent value="products">
            <div className="glass-card p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-white">My Products</h2>
                <Dialog open={showAddProduct} onOpenChange={setShowAddProduct}>
                  <DialogTrigger asChild>
                    <Button data-testid="add-product-button" onClick={() => {
                      setEditingProduct(null);
                      setProductForm({ name: '', description: '', category: '', price: '', stock: '', image_url: '' });
                    }}>
                      <Plus className="w-4 h-4 mr-2" />
                      Add Product
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="bg-slate-800 border-slate-700">
                    <DialogHeader>
                      <DialogTitle className="text-white">
                        {editingProduct ? 'Edit Product' : 'Add New Product'}
                      </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleAddProduct} className="space-y-4">
                      <div>
                        <Label>Product Name</Label>
                        <Input
                          data-testid="product-name-input"
                          value={productForm.name}
                          onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                          required
                          className="bg-slate-700 border-slate-600"
                        />
                      </div>
                      <div>
                        <Label>Description</Label>
                        <Input
                          data-testid="product-description-input"
                          value={productForm.description}
                          onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                          required
                          className="bg-slate-700 border-slate-600"
                        />
                      </div>
                      <div>
                        <Label>Category</Label>
                        <Input
                          data-testid="product-category-input"
                          value={productForm.category}
                          onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                          required
                          className="bg-slate-700 border-slate-600"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label>Price ($)</Label>
                          <Input
                            data-testid="product-price-input"
                            type="number"
                            step="0.01"
                            value={productForm.price}
                            onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                            required
                            className="bg-slate-700 border-slate-600"
                          />
                        </div>
                        <div>
                          <Label>Stock</Label>
                          <Input
                            data-testid="product-stock-input"
                            type="number"
                            value={productForm.stock}
                            onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                            required
                            className="bg-slate-700 border-slate-600"
                          />
                        </div>
                      </div>
                      <div>
                        <Label>Image URL</Label>
                        <Input
                          data-testid="product-image-input"
                          value={productForm.image_url}
                          onChange={(e) => setProductForm({ ...productForm, image_url: e.target.value })}
                          required
                          className="bg-slate-700 border-slate-600"
                        />
                      </div>
                      <Button type="submit" className="w-full" data-testid="submit-product-button">
                        {editingProduct ? 'Update Product' : 'Add Product'}
                      </Button>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>

              <div className="grid-auto-fit" data-testid="products-grid">
                {products.map((product) => (
                  <div key={product.id} className="product-card" data-testid={`product-card-${product.id}`}>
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
                    <span className="inline-block px-3 py-1 bg-slate-700 text-slate-300 rounded-full text-xs mb-4">
                      {product.category}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEditProduct(product)}
                        data-testid={`edit-product-${product.id}`}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleDeleteProduct(product.id)}
                        data-testid={`delete-product-${product.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {products.length === 0 && (
                <div className="text-center py-12" data-testid="no-products-message">
                  <Package className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                  <p className="text-slate-400">No products yet. Add your first product!</p>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="orders">
            <div className="glass-card p-6">
              <h2 className="text-2xl font-bold text-white mb-6">Orders from Retailers</h2>
              <div className="space-y-4" data-testid="orders-list">
                {orders.map((order) => (
                  <div key={order.id} className="product-card" data-testid={`order-card-${order.id}`}>
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-white">Order #{order.id.slice(0, 8)}</h3>
                        <p className="text-slate-400 text-sm">From: {order.buyer_name}</p>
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
                          <span className="text-blue-400">${item.price * item.quantity}</span>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-slate-700 pt-3">
                      <div className="flex justify-between items-center">
                        <span className="text-white font-semibold">Total:</span>
                        <span className="text-2xl font-bold text-blue-400" data-testid={`order-total-${order.id}`}>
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
                  <p className="text-slate-400">No orders yet</p>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default WholesalerDashboard;