import { PrismaClient } from './generated/client/index.js'
import * as crypto from 'crypto'

const prisma = new PrismaClient()

// Fonction pour hasher le mot de passe exactement comme dans l'application
const hashPassword = (password: string) => crypto.createHash('sha256').update(password).digest('hex')

async function main() {
  console.log('⏳ Début du remplissage de la base de données...')

  // 1. Paramètres de l'entreprise
  await prisma.companySettings.upsert({
    where: { id: "1" },
    update: {},
    create: {
      id: "1",
      name: "Dar Al Caftan",
      address: "Quartier Maamora, Kénitra",
      phone: "06 00 00 00 00",
      message: "Merci de votre visite et à très bientôt !",
      rentalConditions: "- Tout retard entraînera une pénalité de 100 DH/jour.\n- La caution sera restituée après vérification.\n- Tout dommage sera déduit de la caution."
    }
  })
  console.log('✅ Paramètres de la boutique ajoutés.')

  // 2. Utilisateurs
  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      passwordHash: hashPassword('123456'),
      role: 'SUPER_ADMIN',
      isActive: true
    }
  })

  await prisma.user.upsert({
    where: { username: 'vendeur' },
    update: {},
    create: {
      username: 'vendeur',
      passwordHash: hashPassword('123456'),
      role: 'USER_VENTE',
      isActive: true
    }
  })
  console.log('✅ Utilisateurs (admin et vendeur) ajoutés.')

  // 3. Catégories & Tissus
  const categories = ['Caftan', 'Takchita', 'Djellaba', 'Accessoires']
  for (const name of categories) {
    await prisma.category.upsert({ where: { name }, update: {}, create: { name } })
  }

  const fabrics = ['Velours (Mobra)', 'Soie', 'Brocart', 'Dentelle']
  for (const name of fabrics) {
    await prisma.fabric.upsert({ where: { name }, update: {}, create: { name } })
  }
  console.log('✅ Catégories et tissus ajoutés.')

  // 4. Clients de test
  await prisma.customer.upsert({
    where: { cin: 'AB123456' },
    update: {},
    create: { cin: 'AB123456', fullName: 'Fatima Zahra', phone: '0611223344', city: 'Kénitra' }
  })

  await prisma.customer.upsert({
    where: { cin: 'CD789012' },
    update: {},
    create: { cin: 'CD789012', fullName: 'Khadija Bennani', phone: '0655667788', city: 'Rabat' }
  })
  console.log('✅ Clients ajoutés.')

  // 5. Produits, Variantes et Stock
  // Produit 1 : Vente & Location
  const produit1 = await prisma.product.findFirst({ where: { name: 'Caftan Royal Jawhara' } })
  if (!produit1) {
    await prisma.product.create({
      data: {
        name: 'Caftan Royal Jawhara',
        type: 'Caftan',
        description: 'Superbe caftan traditionnel perlé à la main.',
        variants: {
          create: {
            color: 'Vert Émeraude',
            size: 'Standard',
            purchasePrice: 1500,
            salePrice: 3500,
            rentPrice: 600,
            priceStatus: 'ACTIVE',
            imagePath: 'uploads/sample1.jpg',
            stockItems: {
              create: [
                { barcode: 'CAF-JAW-VERT-001', stockType: 'RENT', status: 'AVAILABLE' },
                { barcode: 'CAF-JAW-VERT-002', stockType: 'SALE', status: 'AVAILABLE' }
              ]
            }
          }
        }
      }
    })
  }

  // Produit 2 : Location uniquement
  const produit2 = await prisma.product.findFirst({ where: { name: 'Takchita Princesse' } })
  if (!produit2) {
    await prisma.product.create({
      data: {
        name: 'Takchita Princesse',
        type: 'Takchita',
        description: 'Takchita 2 pièces en velours avec broderies dorées.',
        variants: {
          create: {
            color: 'Bordeaux',
            size: 'M',
            purchasePrice: 4000,
            salePrice: null, // Pas à vendre
            rentPrice: 1200,
            priceStatus: 'ACTIVE',
            imagePath: 'uploads/sample2.jpg',
            stockItems: {
              create: [
                { barcode: 'TAK-PRI-BORD-001', stockType: 'RENT', status: 'AVAILABLE' }
              ]
            }
          }
        }
      }
    })
  }
  console.log('✅ Produits, variantes et stock ajoutés.')

  console.log('🎉 BASE DE DONNÉES REMPLIE AVEC SUCCÈS !')
}

main()
  .catch((e) => {
    console.error("❌ Erreur lors du seed :", e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })