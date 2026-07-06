from fastapi import FastAPI, APIRouter, HTTPException, status, Request
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict
import uuid
from datetime import datetime, timezone
import bcrypt
import stripe

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client['supply_chain_db']

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============ Models ============

class UserRegister(BaseModel):
    email: str
    password: str
    name: str
    role: str  # 'wholesaler', 'retailer', 'customer'
    city: str

class UserLogin(BaseModel):
    email: str
    password: str

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: str
    name: str
    role: str
    city: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class WholesalerProduct(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    wholesaler_id: str
    wholesaler_name: str
    name: str
    description: str
    category: str
    price: float
    stock: int
    image_url: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class WholesalerProductCreate(BaseModel):
    name: str
    description: str
    category: str
    price: float
    stock: int
    image_url: str

class RetailerInventory(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    retailer_id: str
    retailer_name: str
    retailer_city: str
    wholesaler_product_id: str
    product_name: str
    product_description: str
    product_category: str
    product_image_url: str
    wholesale_price: float
    customer_price: float
    stock: int
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class RetailerInventoryCreate(BaseModel):
    wholesaler_product_id: str
    quantity: int
    customer_price: float

class Order(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    order_type: str  # 'retailer_purchase' or 'customer_purchase'
    buyer_id: str
    buyer_name: str
    seller_id: str
    seller_name: str
    items: List[dict]
    total_amount: float
    status: str  # 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled'
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class OrderCreate(BaseModel):
    items: List[dict]  # [{product_id, product_name, quantity, price}]

class UpdateOrderStatus(BaseModel):
    status: str

class PaymentTransaction(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    customer_id: str
    customer_name: str
    order_items: List[dict]
    amount: float
    currency: str
    payment_status: str  # 'initiated', 'paid', 'failed', 'expired'
    metadata: Dict[str, str]
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class CreateCheckoutRequest(BaseModel):
    cart_items: List[dict]
    origin_url: str

# ============ Helper Functions ============

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

# ============ Auth Routes ============

@api_router.post("/auth/register", response_model=User)
async def register(user_data: UserRegister):
    # Check if user exists
    existing_user = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create user
    user_obj = User(
        email=user_data.email,
        name=user_data.name,
        role=user_data.role,
        city=user_data.city
    )
    
    doc = user_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    doc['password'] = hash_password(user_data.password)
    
    await db.users.insert_one(doc)
    return user_obj

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    
    if not user or not verify_password(credentials.password, user['password']):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Remove password from response
    user.pop('password', None)
    if isinstance(user.get('created_at'), str):
        user['created_at'] = datetime.fromisoformat(user['created_at'])
    
    return user

# ============ Wholesaler Routes ============

@api_router.post("/wholesaler/products", response_model=WholesalerProduct)
async def create_wholesaler_product(product_data: WholesalerProductCreate, wholesaler_id: str):
    # Get wholesaler info
    wholesaler = await db.users.find_one({"id": wholesaler_id, "role": "wholesaler"}, {"_id": 0})
    if not wholesaler:
        raise HTTPException(status_code=404, detail="Wholesaler not found")
    
    product_obj = WholesalerProduct(
        wholesaler_id=wholesaler_id,
        wholesaler_name=wholesaler['name'],
        **product_data.model_dump()
    )
    
    doc = product_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.wholesaler_products.insert_one(doc)
    return product_obj

@api_router.get("/wholesaler/products", response_model=List[WholesalerProduct])
async def get_wholesaler_products(wholesaler_id: Optional[str] = None):
    query = {"wholesaler_id": wholesaler_id} if wholesaler_id else {}
    products = await db.wholesaler_products.find(query, {"_id": 0}).to_list(1000)
    
    for product in products:
        if isinstance(product.get('created_at'), str):
            product['created_at'] = datetime.fromisoformat(product['created_at'])
    
    return products

@api_router.put("/wholesaler/products/{product_id}")
async def update_wholesaler_product(product_id: str, product_data: WholesalerProductCreate):
    result = await db.wholesaler_products.update_one(
        {"id": product_id},
        {"$set": product_data.model_dump()}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    
    return {"message": "Product updated successfully"}

@api_router.delete("/wholesaler/products/{product_id}")
async def delete_wholesaler_product(product_id: str):
    result = await db.wholesaler_products.delete_one({"id": product_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    
    return {"message": "Product deleted successfully"}

@api_router.get("/wholesaler/orders/{wholesaler_id}", response_model=List[Order])
async def get_wholesaler_orders(wholesaler_id: str):
    orders = await db.orders.find(
        {"seller_id": wholesaler_id, "order_type": "retailer_purchase"},
        {"_id": 0}
    ).to_list(1000)
    
    for order in orders:
        if isinstance(order.get('created_at'), str):
            order['created_at'] = datetime.fromisoformat(order['created_at'])
    
    return orders

# ============ Retailer Routes ============

@api_router.post("/retailer/purchase")
async def retailer_purchase_from_wholesaler(order_data: OrderCreate, retailer_id: str):
    # Get retailer info
    retailer = await db.users.find_one({"id": retailer_id, "role": "retailer"}, {"_id": 0})
    if not retailer:
        raise HTTPException(status_code=404, detail="Retailer not found")
    
    # Validate stock availability and reduce wholesaler stock
    for item in order_data.items:
        wholesaler_product = await db.wholesaler_products.find_one(
            {"id": item['product_id']},
            {"_id": 0}
        )
        
        if not wholesaler_product:
            raise HTTPException(status_code=404, detail=f"Product {item['product_name']} not found")
        
        if wholesaler_product['stock'] < item['quantity']:
            raise HTTPException(
                status_code=400, 
                detail=f"Insufficient stock for {item['product_name']}. Available: {wholesaler_product['stock']}"
            )
        
        # Reduce wholesaler stock
        await db.wholesaler_products.update_one(
            {"id": item['product_id']},
            {"$inc": {"stock": -item['quantity']}}
        )
    
    # Calculate total and get wholesaler info
    total = sum(item['price'] * item['quantity'] for item in order_data.items)
    wholesaler_id = order_data.items[0].get('wholesaler_id', '')
    wholesaler = await db.users.find_one({"id": wholesaler_id}, {"_id": 0})
    
    # Create order
    order_obj = Order(
        order_type="retailer_purchase",
        buyer_id=retailer_id,
        buyer_name=retailer['name'],
        seller_id=wholesaler_id,
        seller_name=wholesaler['name'] if wholesaler else 'Unknown',
        items=order_data.items,
        total_amount=total,
        status="confirmed"
    )
    
    doc = order_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.orders.insert_one(doc)
    
    return {"message": "Purchase order created", "order_id": order_obj.id}

@api_router.post("/retailer/inventory", response_model=RetailerInventory)
async def add_to_retailer_inventory(inventory_data: RetailerInventoryCreate, retailer_id: str):
    # Get retailer info
    retailer = await db.users.find_one({"id": retailer_id, "role": "retailer"}, {"_id": 0})
    if not retailer:
        raise HTTPException(status_code=404, detail="Retailer not found")
    
    # Get wholesaler product
    wholesaler_product = await db.wholesaler_products.find_one(
        {"id": inventory_data.wholesaler_product_id},
        {"_id": 0}
    )
    if not wholesaler_product:
        raise HTTPException(status_code=404, detail="Wholesaler product not found")
    
    # Check if already in inventory
    existing = await db.retailer_inventory.find_one({
        "retailer_id": retailer_id,
        "wholesaler_product_id": inventory_data.wholesaler_product_id
    }, {"_id": 0})
    
    if existing:
        # Update stock
        new_stock = existing['stock'] + inventory_data.quantity
        await db.retailer_inventory.update_one(
            {"id": existing['id']},
            {"$set": {"stock": new_stock, "customer_price": inventory_data.customer_price}}
        )
        existing['stock'] = new_stock
        existing['customer_price'] = inventory_data.customer_price
        if isinstance(existing.get('created_at'), str):
            existing['created_at'] = datetime.fromisoformat(existing['created_at'])
        return existing
    
    # Create new inventory item
    inventory_obj = RetailerInventory(
        retailer_id=retailer_id,
        retailer_name=retailer['name'],
        retailer_city=retailer['city'],
        wholesaler_product_id=inventory_data.wholesaler_product_id,
        product_name=wholesaler_product['name'],
        product_description=wholesaler_product['description'],
        product_category=wholesaler_product['category'],
        product_image_url=wholesaler_product['image_url'],
        wholesale_price=wholesaler_product['price'],
        customer_price=inventory_data.customer_price,
        stock=inventory_data.quantity
    )
    
    doc = inventory_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.retailer_inventory.insert_one(doc)
    return inventory_obj

@api_router.get("/retailer/inventory/{retailer_id}", response_model=List[RetailerInventory])
async def get_retailer_inventory(retailer_id: str):
    inventory = await db.retailer_inventory.find(
        {"retailer_id": retailer_id},
        {"_id": 0}
    ).to_list(1000)
    
    for item in inventory:
        if isinstance(item.get('created_at'), str):
            item['created_at'] = datetime.fromisoformat(item['created_at'])
    
    return inventory

@api_router.put("/retailer/inventory/{inventory_id}")
async def update_retailer_inventory(inventory_id: str, customer_price: float, stock: int):
    result = await db.retailer_inventory.update_one(
        {"id": inventory_id},
        {"$set": {"customer_price": customer_price, "stock": stock}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Inventory item not found")
    
    return {"message": "Inventory updated successfully"}

@api_router.delete("/retailer/inventory/{inventory_id}")
async def delete_retailer_inventory(inventory_id: str):
    result = await db.retailer_inventory.delete_one({"id": inventory_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Inventory item not found")
    
    return {"message": "Inventory item deleted successfully"}

@api_router.get("/retailer/orders/purchases/{retailer_id}", response_model=List[Order])
async def get_retailer_purchase_orders(retailer_id: str):
    orders = await db.orders.find(
        {"buyer_id": retailer_id, "order_type": "retailer_purchase"},
        {"_id": 0}
    ).to_list(1000)
    
    for order in orders:
        if isinstance(order.get('created_at'), str):
            order['created_at'] = datetime.fromisoformat(order['created_at'])
    
    return orders

@api_router.get("/retailer/orders/sales/{retailer_id}", response_model=List[Order])
async def get_retailer_sales_orders(retailer_id: str):
    orders = await db.orders.find(
        {"seller_id": retailer_id, "order_type": "customer_purchase"},
        {"_id": 0}
    ).to_list(1000)
    
    for order in orders:
        if isinstance(order.get('created_at'), str):
            order['created_at'] = datetime.fromisoformat(order['created_at'])
    
    return orders

# ============ Customer Routes ============

@api_router.get("/customer/products", response_model=List[RetailerInventory])
async def get_customer_products(city: Optional[str] = None, category: Optional[str] = None):
    query = {"stock": {"$gt": 0}}
    
    if city:
        query["retailer_city"] = city
    if category:
        query["product_category"] = category
    
    products = await db.retailer_inventory.find(query, {"_id": 0}).to_list(1000)
    
    for product in products:
        if isinstance(product.get('created_at'), str):
            product['created_at'] = datetime.fromisoformat(product['created_at'])
    
    return products

@api_router.get("/customer/orders/{customer_id}", response_model=List[Order])
async def get_customer_orders(customer_id: str):
    orders = await db.orders.find(
        {"buyer_id": customer_id, "order_type": "customer_purchase"},
        {"_id": 0}
    ).to_list(1000)
    
    for order in orders:
        if isinstance(order.get('created_at'), str):
            order['created_at'] = datetime.fromisoformat(order['created_at'])
    
    return orders

# ============ Order Management ============

@api_router.put("/orders/{order_id}/status")
async def update_order_status(order_id: str, status_data: UpdateOrderStatus):
    result = await db.orders.update_one(
        {"id": order_id},
        {"$set": {"status": status_data.status}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Order not found")
    
    return {"message": "Order status updated successfully"}

# ============ Payment Routes (Stripe) - Updated for Local ============

@api_router.post("/payments/create-checkout")
async def create_checkout_session(request: CreateCheckoutRequest, customer_id: str, http_request: Request):
    # Get customer info
    customer = await db.users.find_one({"id": customer_id, "role": "customer"}, {"_id": 0})
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    
    # Calculate total amount (backend-controlled pricing)
    total_amount = sum(float(item['price']) * int(item['quantity']) for item in request.cart_items)
    
    # Initialize Stripe
    stripe.api_key = os.environ.get('STRIPE_API_KEY')
    
    # Get host URL
    host_url = request.origin_url
    
    # Create success and cancel URLs
    success_url = f"{host_url}/customer?payment=success&session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{host_url}/customer?payment=cancelled"
    
    # Prepare metadata
    metadata = {
        "customer_id": customer_id,
        "customer_name": customer['name'],
        "order_type": "customer_purchase"
    }
    
    try:
        # Create Stripe checkout session
        checkout_session = stripe.checkout.Session.create(
            payment_method_types=['card'],
            line_items=[{
                'price_data': {
                    'currency': 'usd',
                    'product_data': {
                        'name': f"Order for {customer['name']}",
                        'description': f"{len(request.cart_items)} items"
                    },
                    'unit_amount': int(total_amount * 100),  # Stripe uses cents
                },
                'quantity': 1,
            }],
            mode='payment',
            success_url=success_url,
            cancel_url=cancel_url,
            metadata=metadata
        )
        
        # Create payment transaction record
        payment_transaction = PaymentTransaction(
            session_id=checkout_session.id,
            customer_id=customer_id,
            customer_name=customer['name'],
            order_items=request.cart_items,
            amount=total_amount,
            currency="usd",
            payment_status="initiated",
            metadata=metadata
        )
        
        doc = payment_transaction.model_dump()
        doc['created_at'] = doc['created_at'].isoformat()
        
        await db.payment_transactions.insert_one(doc)
        
        return {"url": checkout_session.url, "session_id": checkout_session.id}
    
    except stripe.error.StripeError as e:
        logger.error(f"Stripe error: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))


@api_router.get("/payments/checkout-status/{session_id}")
async def get_checkout_status(session_id: str):
    # Get payment transaction from database
    payment_tx = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    
    if not payment_tx:
        raise HTTPException(status_code=404, detail="Payment transaction not found")
    
    # If already processed, return cached status
    if payment_tx['payment_status'] in ['paid', 'failed', 'expired']:
        return payment_tx
    
    # Check status with Stripe
    stripe.api_key = os.environ.get('STRIPE_API_KEY')
    
    try:
        checkout_session = stripe.checkout.Session.retrieve(session_id)
        
        # Map Stripe payment status
        payment_status = 'initiated'
        if checkout_session.payment_status == 'paid':
            payment_status = 'paid'
        elif checkout_session.payment_status == 'unpaid':
            payment_status = 'failed'
        
        # Update payment transaction status
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {
                "payment_status": payment_status,
                "status": checkout_session.status
            }}
        )
        
        # If payment is successful and not already processed, create order
        if payment_status == 'paid' and payment_tx['payment_status'] != 'paid':
            # Create order
            retailer_id = payment_tx['order_items'][0].get('retailer_id', '')
            retailer = await db.users.find_one({"id": retailer_id}, {"_id": 0})
            
            order_obj = Order(
                order_type="customer_purchase",
                buyer_id=payment_tx['customer_id'],
                buyer_name=payment_tx['customer_name'],
                seller_id=retailer_id,
                seller_name=retailer['name'] if retailer else 'Unknown',
                items=payment_tx['order_items'],
                total_amount=payment_tx['amount'],
                status="confirmed"
            )
            
            order_doc = order_obj.model_dump()
            order_doc['created_at'] = order_doc['created_at'].isoformat()
            
            await db.orders.insert_one(order_doc)
            
            # Update retailer inventory stock
            for item in payment_tx['order_items']:
                await db.retailer_inventory.update_one(
                    {"id": item['product_id']},
                    {"$inc": {"stock": -item['quantity']}}
                )
        
        payment_tx['payment_status'] = payment_status
        payment_tx['status'] = checkout_session.status
        
        return payment_tx
    
    except stripe.error.StripeError as e:
        logger.error(f"Stripe error: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    # Get raw request body
    body = await request.body()
    signature = request.headers.get("Stripe-Signature")
    
    stripe.api_key = os.environ.get('STRIPE_API_KEY')
    webhook_secret = os.environ.get('STRIPE_WEBHOOK_SECRET', '')
    
    try:
        # Verify webhook signature
        if webhook_secret:
            event = stripe.Webhook.construct_event(
                body, signature, webhook_secret
            )
        else:
            # For testing without webhook signature verification
            import json
            event = json.loads(body)
        
        # Handle the event
        if event['type'] == 'checkout.session.completed':
            session = event['data']['object']
            
            # Update payment transaction
            await db.payment_transactions.update_one(
                {"session_id": session['id']},
                {"$set": {
                    "payment_status": "paid",
                    "event_type": event['type']
                }}
            )
        
        elif event['type'] == 'checkout.session.expired':
            session = event['data']['object']
            
            await db.payment_transactions.update_one(
                {"session_id": session['id']},
                {"$set": {
                    "payment_status": "expired",
                    "event_type": event['type']
                }}
            )
        
        return {"status": "success"}
    
    except stripe.error.SignatureVerificationError as e:
        logger.error(f"Webhook signature verification failed: {str(e)}")
        raise HTTPException(status_code=400, detail="Invalid signature")
    except Exception as e:
        logger.error(f"Webhook error: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))

# ============ General Routes ============

@api_router.get("/cities")
async def get_cities():
    cities = await db.users.distinct("city")
    return cities

@api_router.get("/categories")
async def get_categories():
    categories = await db.retailer_inventory.distinct("product_category")
    return categories

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()